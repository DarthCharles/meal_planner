# A menu as seven dated days, each listing its slots in meal type order.
# Expects Menu.with_recipe_details preloaded.
class MenuSerializer
  def self.call(menu)
    week = menu.week
    slots_by_weekday = menu.slots.group_by(&:weekday)
    {
      id: menu.id,
      week_start: menu.week_start,
      week_end: week.end_date,
      people_count: menu.people_count,
      created_at: menu.created_at&.utc,
      days: Weekday::NUMBERS.map do |weekday|
        slots = slots_by_weekday.fetch(weekday, []).sort_by { |slot| MealType.position(slot.meal_type) }
        { weekday: Weekday.name_of(weekday), date: week.date_for(weekday), slots: slots.map { |slot| MenuSlotSerializer.call(slot) } }
      end
    }
  end

  def self.summary(menu)
    { id: menu.id, week_start: menu.week_start, week_end: menu.week.end_date, people_count: menu.people_count }
  end
end
