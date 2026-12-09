# Home for one client date. `current_menu` is the full menu or null.
class HomeSerializer
  def self.call(home)
    {
      current_week: WeekSerializer.call(home.current_week),
      current_menu: home.current_menu && MenuSerializer.call(home.current_menu),
      next_week: WeekSerializer.call(home.next_week),
      next_week_menu_id: home.next_week_menu_id,
      has_menus: home.has_menus,
      has_meals: home.has_meals
    }
  end
end
