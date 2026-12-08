# What Home shows for the client's local date: the week containing it and the
# week after. Nothing depends on the server clock.
class HomeQuery
  Result = Data.define(:current_week, :current_menu, :next_week, :next_week_menu_id, :has_menus, :has_meals)

  def call(date:)
    current_week = Week.containing(date)
    next_week = current_week.following
    current_menu = Menu.with_recipe_details.find_by(week_start: current_week.start)
    next_week_menu_id = Menu.where(week_start: next_week.start).pick(:id)
    Result.new(
      current_week: current_week,
      current_menu: current_menu,
      next_week: next_week,
      next_week_menu_id: next_week_menu_id,
      has_menus: current_menu.present? || next_week_menu_id.present? || Menu.exists?,
      has_meals: Meal.active.exists?
    )
  end
end
