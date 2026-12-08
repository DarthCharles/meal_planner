require "test_helper"

class WeekTest < ActiveSupport::TestCase
  test "contains the Monday-to-Sunday week of any date" do
    week = Week.containing(Date.new(2026, 12, 6)) # Sunday
    assert_equal Date.new(2026, 11, 30), week.start
    assert_equal Date.new(2026, 12, 6), week.end_date
    assert_equal week, Week.containing(Date.new(2026, 11, 30))
    assert_equal Date.new(2026, 12, 7), week.following.start
    assert_equal Date.new(2026, 11, 23), week.preceding.start
  end

  test "starts only on a Monday" do
    assert_equal Date.new(2026, 11, 30), Week.starting(Date.new(2026, 11, 30)).start
    assert_raises(ArgumentError) { Week.starting(Date.new(2026, 12, 1)) }
  end

  test "maps weekday numbers to dates and back" do
    week = Week.starting(Date.new(2026, 11, 30))
    assert_equal Date.new(2026, 11, 30), week.date_for(1)
    assert_equal Date.new(2026, 12, 6), week.date_for(7)
    assert_raises(ArgumentError) { week.date_for(8) }
    assert_equal 5, week.weekday_of(Date.new(2026, 12, 4))
    assert_nil week.weekday_of(Date.new(2026, 12, 7))
  end

  test "the server plans the week after the current one" do
    assert_equal Date.new(2026, 12, 7), MenuGenerationService.next_week(today: Date.new(2026, 12, 6)).start
    assert_equal Date.new(2026, 12, 14), MenuGenerationService.next_week(today: Date.new(2026, 12, 7)).start
  end
end
