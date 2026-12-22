# Record builders shared across test files. Reference data (units, weekdays,
# meal types, shopping categories) lives in Ruby catalogs, so there are no
# fixtures.
module Builders
  def create_household(name: "Test household", people_count: 1)
    Household.create!(name: name).tap do |record|
      record.setting.update!(default_people_count: people_count) if people_count != 1
    end
  end

  def household = @household ||= create_household

  # A meal tagged with the named meal types and, optionally, preferred weekday names.
  def create_meal(name, *types, preferred_days: [], servings: 1, household: self.household, **attributes)
    meal = household.meals.create!(name: name, servings: servings, **attributes)
    types.each { |type| meal.meal_meal_types.create!(meal_type: type.to_s) }
    preferred_days.each { |day| meal.meal_preferred_weekdays.create!(weekday: Weekday.number_of(day.to_s)) }
    meal.meal_meal_types.reset
    meal.meal_preferred_weekdays.reset
    meal
  end

  # A household's addition.
  def create_ingredient(name, household: self.household, **attributes)
    household.ingredients.create!(name: name, **attributes)
  end

  def create_listed_ingredient(name_en, name_es: name_en, code: name_en.parameterize(separator: "_"), **attributes)
    Ingredient.create!(code: code, name_en: name_en, name_es: name_es, **attributes)
  end

  # How the household buys an ingredient; without `buy_by` it is not answered.
  def create_buying(ingredient, household: self.household, **attributes)
    household.household_ingredients.create!(ingredient: ingredient, **attributes)
  end

  # Adds a recipe row at the end of the meal; `ingredient` is a record or the
  # name of a new addition.
  def add_recipe_row(meal, ingredient, quantity, unit = "g", **attributes)
    unit = unit.to_s
    ingredient = create_ingredient(ingredient, household: meal.household) if ingredient.is_a?(String)
    position = (meal.meal_ingredients.maximum(:position) || -1) + 1
    quantity = Quantity.parse(quantity) || raise(ArgumentError, "invalid quantity #{quantity.inspect}") unless quantity.is_a?(Rational)
    row = meal.meal_ingredients.create!(ingredient: ingredient, quantity: quantity, unit: unit, position: position, **attributes)
    meal.meal_ingredients.reset
    row
  end

  def create_menu(week_start = Date.new(2026, 11, 30), people_count: 1, household: self.household)
    household.menus.create!(week_start: week_start, people_count: people_count)
  end

  # Puts a meal in the menu's slot for a weekday name and meal type.
  def schedule_meal(menu, meal, weekday:, meal_type: :dinner)
    slot = menu.slots.create!(weekday: Weekday.number_of(weekday.to_s), meal_type: meal_type.to_s, meal: meal)
    menu.slots.reset
    slot
  end

  # A library with the given number of meals per meal type.
  def create_generation_pool(breakfast: 7, lunch: 7, dinner: 7, household: self.household)
    { breakfast: breakfast, lunch: lunch, dinner: dinner }.each do |type, count|
      count.times { |index| create_meal("#{type} #{index}", type, household: household) }
    end
  end
end
