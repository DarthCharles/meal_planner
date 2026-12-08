class MenuHomeQuery
  # `date` is the client's local date. The next week is the one the server plans.
  def call(date:)
    current_week = Week.containing(date)
    next_week = MenuGenerationService.next_week
    current_menu = Menu.with_recipe_details.find_by(week_start: current_week.start)
    next_week_menu_id = Menu.where(week_start: next_week.start).pick(:id)

    {
      current_menu: current_menu,
      next_week: { week_start: next_week.start, week_end: next_week.end_date },
      next_week_menu_id: next_week_menu_id,
      has_saved_menus: current_menu.present? || next_week_menu_id.present? || Menu.exists?,
      has_meals: Meal.active.exists?
    }
  end
end
