# Weekdays are numbered 1 (Monday) to 7 (Sunday), as Date#cwday numbers them.
# The API names them; the database stores the number.
module Weekday
  NAMES = %w[monday tuesday wednesday thursday friday saturday sunday].freeze
  NUMBERS = (1..7).freeze

  def self.number_of(name) = NAMES.index(name)&.succ

  def self.name_of(number) = NAMES.fetch(number - 1)
end
