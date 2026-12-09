# Home for one client date, from a HomeQuery::Result. `current_menu` is the
# full menu or null.
class HomeSerializer < ApplicationResource
  one :current_week, resource: WeekSerializer
  typelize "MenuSerializer | null"
  one :current_menu, resource: MenuSerializer
  one :next_week, resource: WeekSerializer
  typelize next_week_menu_id: "string | null", has_menus: :boolean, has_meals: :boolean
  attributes :next_week_menu_id, :has_menus, :has_meals
end
