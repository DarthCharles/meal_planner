# The first and last dates of a week.
class WeekSerializer < ApplicationResource
  extend WeekFields

  week_attributes(&:itself)
end
