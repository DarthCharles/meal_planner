# frozen_string_literal: true

class MenuGenerationService
  NOT_GIVEN = Object.new.freeze

  # `random` breaks ties between equally good schedules; inject a seeded one
  # for repeatable plans.
  def initialize(random: Random.new)
    @random = random
  end

  # The week the server plans: the one after the current date.
  def self.next_week(today: Date.current) = Week.containing(today).following

  # Plans the week and returns the new menu preloaded for rendering, or nil when
  # replace is false and the week already has a menu. Replacing a week deletes
  # its menu and shopping list. Without a people count, a replaced week keeps
  # its own and a new week takes the household default (D20).
  def call(week:, people_count: NOT_GIVEN, replace: true)
    Menu.transaction do |transaction|
      existing = Menu.find_by(week_start: week.start)
      next if existing && !replace

      if people_count.equal?(NOT_GIVEN)
        people_count = existing&.people_count || HouseholdSetting.current.default_people_count
      end
      menu = Menu.new(week_start: week.start, people_count: people_count)
      menu.validate!
      schedule = plan(week, existing)
      replace_menu(existing, transaction) if existing
      menu.save!
      schedule.each do |slot|
        menu.slots.create!(weekday: slot.weekday, meal_type: slot.meal_type, meal_id: slot.meal_id)
      end
      Menu.with_recipe_details.find(menu.id)
    end
  end

  private

  # Active meals with a type, and how recently each was planned. A replaced
  # menu's meals count as used this week, so a new plan differs where it can.
  def plan(week, existing)
    candidates = Meal.active.with_tags.map { |meal| WeeklySchedulePlanner::Candidate.from(meal) }
    weeks_away = recent_weeks_away(week)
    existing&.slots&.each { |slot| weeks_away[slot.meal_id] = 0 }
    WeeklySchedulePlanner.new(candidates, weeks_away: weeks_away, random: @random).call
  end

  # Meal id => weeks between `week` and the nearest other menu that uses the
  # meal, for menus fewer than RECENT_WEEKS away in either direction.
  def recent_weeks_away(week)
    span = WeeklySchedulePlanner::RECENT_WEEKS * 7
    MenuSlot.joins(:menu)
      .where(menus: { week_start: (week.start - span)..(week.start + span) })
      .where.not(menus: { week_start: week.start })
      .pluck(:meal_id, "menus.week_start")
      .each_with_object({}) do |(meal_id, week_start), weeks_away|
        # A column of the joined table may come back as text.
        distance = (week_start.to_date - week.start).to_i.abs / 7
        weeks_away[meal_id] = [weeks_away[meal_id], distance].compact.min
      end
  end

  def replace_menu(menu, transaction)
    had_list = menu.shopping_list.present?
    menu_id = menu.id
    menu.destroy!
    transaction.after_commit { ShoppingListChannel.broadcast_change(menu_id) } if had_list
  end
end
