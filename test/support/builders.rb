# Record builders shared across test files. Reference data (weekdays, meal
# types, units) comes from fixtures: use weekdays(:monday), meal_types(:lunch),
# and units(:g).
module Builders
  # A meal tagged with the named meal types.
  def create_meal(name, *types, **attributes)
    Meal.create!(name: name, description: "Recipe", servings: 1,
      meal_types: types.map { |type| meal_types(type) }, **attributes)
  end

  # IDs for a meal save request, which requires at least one meal type.
  def meal_type_ids(*types)
    (types.presence || [:dinner]).map { |type| meal_types(type).id }
  end

  # Adds a recipe row; `ingredient` is a record or the name of a new ingredient.
  def add_recipe_row(meal, ingredient, quantity, unit = :g, **attributes)
    ingredient = Ingredient.create!(name: ingredient) if ingredient.is_a?(String)
    meal.meal_ingredients.create!(ingredient: ingredient, quantity: quantity, unit: units(unit), **attributes)
  end

  # Puts a meal on a weekday of the menu, creating the day when needed.
  def schedule_meal(menu, meal, weekday:, meal_type: nil)
    day = menu.days.find_or_create_by!(weekday: weekdays(weekday))
    meal_type = meal_types(meal_type) unless meal_type.nil? || meal_type.is_a?(MealType)
    day.daily_meals.create!(meal: meal, meal_type: meal_type)
  end

  # Replaces every meal with a library of the given size per meal type.
  def create_generation_pool(breakfast: 7, lunch: 7, dinner: 7)
    Meal.destroy_all
    { breakfast: breakfast, lunch: lunch, dinner: dinner }.each do |type, count|
      count.times { |index| create_meal("#{type} #{index}", type) }
    end
  end
end
