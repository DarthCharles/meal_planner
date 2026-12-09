# A menu as seven dated days, each listing its slots in meal type order.
# Expects Menu.with_recipe_details preloaded.
class MenuSerializer < ApplicationResource
  extend WeekFields

  attributes :id
  week_attributes(&:week)
  attributes :people_count
  typelize :string
  attribute(:created_at) { |menu| menu.created_at&.utc }
  many :days, resource: MenuDaySerializer, source: proc { MenuDaySerializer.days(self) }
end
