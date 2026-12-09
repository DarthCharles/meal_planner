# A menu in the menu list: its week and people count, without days.
class MenuSummarySerializer < ApplicationResource
  extend WeekFields

  typelize_from Menu
  attributes :id
  week_attributes(&:week)
  attributes :people_count
end
