# A Monday-to-Sunday week. The one home of week rules.
class Week
  include Comparable

  attr_reader :start

  def self.containing(date) = new(date.to_date.beginning_of_week(:monday))

  def self.starting(monday)
    date = monday.to_date
    raise ArgumentError, "#{date} is not a Monday" unless date.cwday == 1

    new(date)
  end

  # Use containing or starting; both guarantee a Monday.
  def initialize(start)
    @start = start
    freeze
  end

  def end_date = start + 6

  def following = Week.new(start + 7)

  def preceding = Week.new(start - 7)

  def date_for(weekday)
    raise ArgumentError, "weekday must be 1..7" unless Weekday::NUMBERS.cover?(weekday)

    start + (weekday - 1)
  end

  # The weekday number of a date in this week, or nil outside it.
  def weekday_of(date) = include?(date) ? date.cwday : nil

  def include?(date) = (start..end_date).cover?(date)

  def dates = (start..end_date).to_a

  def <=>(other) = other.is_a?(Week) ? start <=> other.start : nil

  def hash = start.hash

  alias eql? ==

  def to_s = "#{start.iso8601} – #{end_date.iso8601}"
end
