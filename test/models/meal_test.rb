require "test_helper"

class MealTest < ActiveSupport::TestCase
  test "cleans names, stores blank text as null, and checks recipe URLs" do
    meal = create_meal("  Jalapeño   poppers ", :lunch, instructions: "  ", recipe_url: " ")
    assert_equal ["Jalapeño poppers", "jalapeno poppers", nil, nil], [meal.name, meal.normalized_name, meal.instructions, meal.recipe_url]

    ["ftp://example.com/recipe", "not a url", "https://", "http://#{"a" * 2048}.com"].each do |url|
      meal.recipe_url = url
      assert_not meal.valid?, url
    end
    meal.recipe_url = "https://example.com/tacos"
    assert meal.valid?
  end

  test "servings are whole numbers from 1 to 100" do
    meal = create_meal("Soup", :lunch)
    [0, 101, 1.5, "2.5", "abc", nil].each do |invalid|
      meal.servings = invalid
      assert_not meal.valid?, invalid.inspect
    end
    meal.servings = "100"
    assert meal.valid?
  end

  test "names are unique among active meals only" do
    first = create_meal("Bean toast", :breakfast)
    assert_not household.meals.build(name: "bean toast", servings: 1).valid?

    first.archive!
    assert first.archived?
    second = create_meal("Bean toast", :breakfast)
    assert second.valid?
    assert_equal [second], Meal.active.where(normalized_name: "bean toast").to_a
  end

  test "archiving keeps the meal's slots and recipe" do
    meal = create_meal("Stew", :dinner)
    add_recipe_row(meal, "Corn", 200)
    slot = schedule_meal(create_menu, meal, weekday: :monday)

    meal.archive!
    assert_equal meal, slot.reload.meal
    assert_equal 1, meal.meal_ingredients.count
    error = assert_raises(ActiveRecord::StatementInvalid) { meal.delete }
    assert_instance_of PG::RestrictViolation, error.cause
  end

  test "preferred weekdays read Monday first and restrict days only when present" do
    meal = create_meal("Pizza", :dinner, preferred_days: %i[sunday friday])
    assert_equal [5, 7], meal.preferred_weekdays
    assert_equal %w[friday sunday], meal.preferred_days
    assert meal.outside_preferred_days?(1)
    assert_not meal.outside_preferred_days?(5)
    assert_not create_meal("Tacos", :dinner).outside_preferred_days?(1)
  end

  test "deleting a meal row cascades to its types, weekdays, and recipe rows" do
    meal = create_meal("Soup", :lunch, preferred_days: %i[monday])
    add_recipe_row(meal, "Carrot", 1, :piece)
    meal.delete
    assert_empty MealMealType.where(meal_id: meal.id)
    assert_empty MealPreferredWeekday.where(meal_id: meal.id)
    assert_empty MealIngredient.where(meal_id: meal.id)
  end
end
