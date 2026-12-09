# One dated day of a menu with its slots, from the hashes `days` builds.
class MenuDaySerializer < ApplicationResource
  typelize weekday: CodeTypes::WEEKDAY, date: :string
  attributes :weekday, :date
  many :slots, resource: MenuSlotSerializer

  # Monday to Sunday, each with the menu's slots for that weekday in meal
  # type order.
  def self.days(menu)
    week = menu.week
    slots_by_weekday = menu.slots.group_by(&:weekday)
    Weekday::NUMBERS.map do |weekday|
      slots = slots_by_weekday.fetch(weekday, []).sort_by { |slot| MealType.position(slot.meal_type) }
      { weekday: Weekday.name_of(weekday), date: week.date_for(weekday), slots: slots }
    end
  end
end
