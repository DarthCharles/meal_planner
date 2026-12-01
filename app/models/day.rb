class Day < ApplicationRecord
  belongs_to :menu
  belongs_to :weekday

  has_many :daily_meals, dependent: :destroy
  has_many :meals, through: :daily_meals

  def schedule_meals(meals)
    meal_types = MealType.scheduled.index_by(&:id)
    scheduled_type_ids = meal_types.keys
    eligible_type_ids = meals.to_h do |meal|
      [meal.id, scheduled_type_ids & meal.meal_types.map(&:id)]
    end

    slots = {}
    meals.each { |meal| assign_meal_type(meal.id, eligible_type_ids, slots, []) }
    types_by_meal = slots.invert
    meals.each do |meal|
      daily_meals.build(meal: meal, meal_type: meal_types[types_by_meal[meal.id]])
    end
  end

  def as_json(options = {})
    assignments = daily_meals.loaded? ? daily_meals.to_a : daily_meals.includes(:meal, :meal_type).to_a
    assignments = assignments.sort_by do |assignment|
      [assignment.meal_type&.schedule_order || Float::INFINITY,
        assignment.meal_type_id || Float::INFINITY, assignment.id]
    end
    {}.tap do |h|
      h[:id] = id
      h[:weekday] = weekday.name
      h[:meals] = assignments.map do |assignment|
        assignment.meal.as_json.merge(assignment_id: assignment.id,
          meal_type_id: assignment.meal_type_id, meal_type: assignment.meal_type&.description)
      end
    end
  end

  private

  def assign_meal_type(meal_id, eligible_type_ids, slots, tried)
    eligible_type_ids.fetch(meal_id).each do |type_id|
      next if tried.include?(type_id)

      tried << type_id
      occupant = slots[type_id]
      # Move an earlier meal to another eligible slot if this slot is occupied.
      if occupant.nil? || assign_meal_type(occupant, eligible_type_ids, slots, tried)
        slots[type_id] = meal_id
        return true
      end
    end
    false
  end
end
