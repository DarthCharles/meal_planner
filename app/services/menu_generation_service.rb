# frozen_string_literal: true

# Plans weekly menus with WeeklySchedulePlanner. `create` plans a week that has
# no menu; `regenerate` replans an existing menu in place, keeping its id and
# shopping list. Both raise ApplicationError on rejection and write
# nothing then.
class MenuGenerationService
  NOT_GIVEN = Object.new.freeze

  # The earliest week a client may plan, from the server's date in
  # APP_TIME_ZONE. Starting a day back covers clients west of the server whose
  # local date is still the previous day.
  def self.earliest_week(today: Date.current) = Week.containing(today - 1)

  # The week the scheduled task plans: the one after today in APP_TIME_ZONE.
  def self.next_week(today: Date.current) = Week.containing(today).following

  # `random` breaks ties between equally good schedules; inject a seeded one
  # for repeatable plans.
  def initialize(random: Random.new)
    @random = random
  end

  # Plans the week starting `week_start` (a Monday, not before earliest_week)
  # and returns the new menu preloaded for rendering. Without a people count,
  # the menu takes the household default.
  def create(household:, week_start:, people_count: NOT_GIVEN, today: Date.current)
    week = plannable_week!(week_start, today)
    menu = Menu.transaction do
      existing_id = household.menus.where(week_start: week.start).pick(:id)
      raise ApplicationError.conflict(:menu_exists, menu_id: existing_id) if existing_id

      people_count = household.setting.default_people_count if people_count.equal?(NOT_GIVEN)
      menu = household.menus.build(week_start: week.start, people_count: people_count)
      menu.validate!
      slots = plan(household: household, week: week)
      menu.save!
      create_slots(household: household, menu: menu, slots: slots)
      menu
    end
    household.menus.with_recipe_details.find(menu.id)
  rescue ActiveRecord::RecordNotUnique
    existing_id = household.menus.where(week_start: week.start).pick(:id)
    raise unless existing_id

    raise ApplicationError.conflict(:menu_exists, menu_id: existing_id)
  end

  # Replans every slot of the menu in place: same id, same shopping list,
  # which then reads stale. The menu's current meals count as used this week,
  # so the new plan differs where the library allows. Refuses a week before
  # the one containing `date`, the client's local date.
  def regenerate(household:, menu_id:, date:, people_count: NOT_GIVEN)
    menu = Menu.transaction do |transaction|
      menu = household.menus.preload(:slots).find_uuid!(menu_id)
      raise ApplicationError.conflict(:menu_in_past) if menu.week < Week.containing(date)

      menu.people_count = people_count unless people_count.equal?(NOT_GIVEN)
      menu.validate!
      slots = plan(household: household, week: menu.week, replacing: menu)
      MenuSlot.where(menu_id: menu.id).delete_all
      create_slots(household: household, menu: menu, slots: slots)
      menu.save!
      transaction.after_commit { ShoppingListChannel.broadcast_menu_changed(menu.id) }
      menu
    end
    household.menus.with_recipe_details.find(menu.id)
  end

  private

  def plannable_week!(week_start, today)
    raise ApplicationError.invalid_field(:week_start, :not_monday) unless week_start.cwday == 1

    week = Week.starting(week_start)
    raise ApplicationError.invalid_field(:week_start, :too_early) if week < self.class.earliest_week(today: today)

    week
  end

  # Active meals with a type, and how recently each was planned. A replaced
  # menu's meals count as used this week.
  def plan(household:, week:, replacing: nil)
    candidates = household.meals.active.with_tags.map { |meal| WeeklySchedulePlanner::Candidate.from(meal) }
    weeks_away = recent_weeks_away(household: household, week: week)
    replacing&.slots&.each { |slot| weeks_away[slot.meal_id] = 0 }
    WeeklySchedulePlanner.new(candidates, weeks_away: weeks_away, random: @random).call
  end

  # Meal id => weeks between `week` and the nearest other menu that uses the
  # meal, for menus fewer than RECENT_WEEKS away in either direction.
  def recent_weeks_away(household:, week:)
    span = WeeklySchedulePlanner::RECENT_WEEKS * 7
    MenuSlot.joins(:menu).merge(household.menus)
      .where(menus: { week_start: (week.start - span)..(week.start + span) })
      .where.not(menus: { week_start: week.start })
      .pluck(:meal_id, "menus.week_start")
      .each_with_object({}) do |(meal_id, week_start), weeks_away|
        # A column of the joined table may come back as text.
        distance = (week_start.to_date - week.start).to_i.abs / 7
        weeks_away[meal_id] = [weeks_away[meal_id], distance].compact.min
      end
  end

  def create_slots(household:, menu:, slots:)
    meals = household.meals.where(id: slots.map(&:meal_id)).index_by(&:id)
    slots.each do |slot|
      menu.slots.create!(weekday: slot.weekday, meal_type: slot.meal_type, meal: meals[slot.meal_id])
    end
    menu.slots.reset
  end
end
