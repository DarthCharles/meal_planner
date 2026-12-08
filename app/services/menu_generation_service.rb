# frozen_string_literal: true

class MenuGenerationService
  class InsufficientMealsError < StandardError; end

  NOT_GIVEN = Object.new.freeze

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
      schedule = MealScheduleService.new.call
      replace_menu(existing, transaction) if existing
      menu.save!
      schedule.each do |slot|
        menu.slots.create!(weekday: slot[:weekday], meal_type: slot[:meal_type], meal: slot[:meal])
      end
      Menu.with_recipe_details.find(menu.id)
    end
  end

  private

  def replace_menu(menu, transaction)
    had_list = menu.shopping_list.present?
    menu_id = menu.id
    menu.destroy!
    transaction.after_commit { ShoppingListChannel.broadcast_change(menu_id) } if had_list
  end
end
