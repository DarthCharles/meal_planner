# frozen_string_literal: true

class MenuGenerationService
  class InsufficientMealsError < StandardError; end

  WEEKDAY_ORDER = %w[monday tuesday wednesday thursday friday saturday sunday].freeze
  PRESERVE_PEOPLE_COUNT = Object.new.freeze

  def self.next_monday(from: Time.current)
    from.utc.to_date.next_occurring(:monday)
  end

  # Returns the new menu preloaded for rendering, or nil when replace is false and the week already has a menu.
  def call(week_start:, people_count: PRESERVE_PEOPLE_COUNT, replace: true)
    Menu.transaction do |transaction|
      existing = week_menus(week_start)
      next if !replace && existing.exists?

      schedule = MealScheduleService.new.call
      menu = replace_or_create_menu(existing, week_start, people_count, transaction)
      days = menu.days.includes(:weekday).index_by { |day| day.weekday.name }
      schedule.each do |assignment|
        DailyMeal.create!(day: days.fetch(assignment[:weekday]), meal: assignment[:meal],
          meal_type: assignment[:meal_type])
      end
      notices = schedule.select { |assignment| assignment[:exception] }.map do |assignment|
        meal = assignment[:meal]
        { "meal_name" => meal.name, "weekday" => assignment[:weekday], "preferred_days" => meal.preferred_days }
      end
      menu.update!(generation_notices: notices)
      Menu.with_recipe_details.find(menu.id)
    end
  end

  private

  def week_menus(week_start)
    from_begin = week_start.to_date.in_time_zone("UTC")
    Menu.where(from: from_begin...from_begin.advance(weeks: 1))
  end

  def replace_or_create_menu(existing, week_start, people_count, transaction)
    from_begin = week_start.to_date.in_time_zone("UTC")
    from_end = from_begin.advance(weeks: 1)
    if people_count.equal?(PRESERVE_PEOPLE_COUNT)
      people_count = existing.order(from: :desc, id: :desc).first&.people_count || 1
    end
    menu = Menu.new(people_count: people_count)
    menu.validate!
    removed_list_menu_ids = ShoppingList.where(menu_id: existing.select(:id)).pluck(:menu_id)
    existing.find_each(&:destroy!)
    transaction.after_commit do
      removed_list_menu_ids.each { |menu_id| ShoppingListChannel.broadcast_change(menu_id) }
    end
    create_menu(menu, from: from_begin, to: from_end - 1.second)
  end

  def create_menu(menu, from:, to:)
    menu.update!(from: from, to: to)
    WEEKDAY_ORDER.each do |name|
      weekday = Weekday.find_by!(name: name)
      Day.create!(menu: menu, weekday: weekday)
    end
    menu
  end
end
