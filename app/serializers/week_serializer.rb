# The first and last dates of a week, as menus, Home, and shopping lists show it.
class WeekSerializer
  def self.call(week) = { week_start: week.start, week_end: week.end_date }
end
