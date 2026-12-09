# Home for one client date, from a HomeQuery::Result. `current_menu` is the
# full menu or null.
class HomeSerializer < ApplicationResource
  one :current_week, resource: WeekSerializer
  one :current_menu, resource: MenuSerializer
  one :next_week, resource: WeekSerializer
  attributes :next_week_menu_id, :has_menus, :has_meals
end
