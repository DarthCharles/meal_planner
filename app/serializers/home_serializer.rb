# Home for one client date. `current_menu` is the full menu or null.
class HomeSerializer
  def self.call(home)
    {
      current_week: week(home.current_week),
      current_menu: home.current_menu && MenuSerializer.call(home.current_menu),
      next_week: week(home.next_week),
      next_week_menu_id: home.next_week_menu_id,
      has_menus: home.has_menus,
      has_meals: home.has_meals
    }
  end

  def self.week(week) = { week_start: week.start, week_end: week.end_date }
  private_class_method :week
end
