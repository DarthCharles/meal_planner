# The week_start and week_end fields that menus, Home, and shopping lists show.
# A resource extends this module and passes a block that returns the Week.
module WeekFields
  def week_attributes(&week)
    attribute(:week_start) { |object| week.call(object).start }
    attribute(:week_end) { |object| week.call(object).end_date }
  end
end
