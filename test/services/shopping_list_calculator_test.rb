require "test_helper"

class ShoppingListCalculatorTest < ActiveSupport::TestCase
  setup do
    @menu = create_menu(Date.new(2026, 11, 16))
  end

  test "sums rows exactly across slots, scaled by people and servings" do
    chicken = create_ingredient("Chicken", buy_by: "weight")
    meal = recipe(chicken, [["0.5", :kg], [300, :g]], servings: 4)
    @menu.update!(people_count: 2)
    plan(meal, :monday, :tuesday)
    schedule_meal(create_menu(Date.new(2026, 11, 23)), meal, weekday: :monday)
    assert_equal ["800", "g", "800", "g", "calculated"], line.values_at(:quantity, :unit, :needed_quantity, :needed_unit, :status)
  end

  test "thirds stay exact and pieces round up after display rounding" do
    onion = create_ingredient("Onion", buy_by: "piece")
    meal = recipe(onion, [["⅔", :piece]])
    plan(meal, :monday, :tuesday, :wednesday)
    assert_equal ["2", "piece", "2"], line.values_at(:quantity, :unit, :needed_quantity)

    meal.meal_ingredients.sole.update!(quantity: Rational(6, 5))
    assert_equal ["4", "3.6"], line.values_at(:quantity, :needed_quantity)
  end

  test "culinary volumes combine and large amounts switch to kg and l" do
    oil = create_ingredient("Oil", buy_by: "volume")
    plan(recipe(oil, [[1, :tablespoon], [3, :teaspoon], ["½", :cup]]), :monday)
    assert_equal ["150", "ml"], line.values_at(:quantity, :unit)

    rice = create_ingredient("Rice", buy_by: "weight")
    plan(recipe(rice, [[1200, :g]]), :tuesday)
    assert_equal ["1.2", "kg", "1.2", "kg"], line(rice).values_at(:quantity, :unit, :needed_quantity, :needed_unit)
  end

  test "packages count by size and round up, and recipe package rows count directly" do
    mayo = create_ingredient("Mayonnaise", buy_by: "package", package_name: "jar", package_size: 390, package_size_unit: "g")
    meal = recipe(mayo, [[1, :g]])
    plan(meal, :monday)
    row = meal.meal_ingredients.sole
    { 36 => ["1", "0.092"], 390 => ["1", "1"], 400 => ["2", "1.026"], 780 => ["2", "2"] }.each do |grams, expected|
      row.update!(quantity: grams)
      assert_equal ["package", "jar", *expected], line.values_at(:unit, :package_name, :quantity, :needed_quantity), grams
    end

    tuna = create_ingredient("Tuna", buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    plan(recipe(tuna, [["½", :package], [140, :g]]), :tuesday)
    assert_equal ["2", "1.5", "calculated"], line(tuna).values_at(:quantity, :needed_quantity, :status)
  end

  test "equivalences convert between mass, volume, and pieces and mark the line approximate" do
    chicken = create_ingredient("Chicken", buy_by: "weight", grams_per_piece: 272)
    plan(recipe(chicken, [[2, :piece], [100, :g]]), :monday)
    assert_equal ["644", "g", "approximate"], line.values_at(:quantity, :unit, :status)

    milk = create_ingredient("Milk", buy_by: "package", package_name: "bottle", package_size: 1000, package_size_unit: "ml",
      grams_per_ml: "1.03")
    plan(recipe(milk, [[515, :g]]), :tuesday)
    assert_equal ["1", "0.5", "approximate"], line(milk).values_at(:quantity, :needed_quantity, :status)
  end

  test "rows that cannot convert stay as a leftover in their own unit and name the missing equivalence" do
    tomato = create_ingredient("Tomato", buy_by: "piece")
    plan(recipe(tomato, [[200, :g], [2, :piece], [100, :g]]), :monday)
    assert_equal ["2", "piece", [{ quantity: "300", unit: "g" }], "partial", "grams_per_piece"],
      line.values_at(:quantity, :unit, :leftovers, :status, :missing_equivalence)

    tomato.update!(grams_per_piece: 150)
    assert_equal ["4", [], "approximate", nil], line.values_at(:quantity, :leftovers, :status, :missing_equivalence)
  end

  test "a line with nothing convertible has no amount to buy" do
    beans = create_ingredient("Beans", buy_by: "volume")
    plan(recipe(beans, [[80, :g]]), :monday)
    assert_equal [nil, nil, nil, [{ quantity: "80", unit: "g" }], "partial", "grams_per_ml"],
      line.values_at(:quantity, :unit, :needed_quantity, :leftovers, :status, :missing_equivalence)
  end

  test "omitted ingredients, empty recipes, and tiny amounts" do
    salt = create_ingredient("Salt", omit_from_shopping_list: true)
    flour = create_ingredient("Flour")
    yeast = create_ingredient("Yeast")
    meal = recipe(flour, [[1, :g]], servings: 3)
    add_recipe_row(meal, salt, 5)
    add_recipe_row(meal, yeast, "0.000001")
    empty = create_meal("Empty recipe", :lunch)
    plan(meal, :monday, :tuesday)
    schedule_meal(@menu, empty, weekday: :monday, meal_type: :lunch)

    calculator = ShoppingListCalculator.new(household: household, menu_id: @menu.id)
    assert_equal [["Flour", "0.667"], ["Yeast", "0.001"]], calculator.lines.map { |entry| [entry[:name], Quantity.decimal_text(entry[:quantity])] }.sort
    assert_equal [empty.id], calculator.meals_without_ingredients
  end

  test "the preview sorts by category and name and lists the meals per line" do
    zucchini = create_ingredient("Zucchini", shopping_category: "produce")
    apples = create_ingredient("Apples", shopping_category: "frozen")
    acai = create_ingredient("Açaí", shopping_category: "frozen")
    meal = recipe(zucchini, [[1, :g]])
    add_recipe_row(meal, apples, 1)
    add_recipe_row(meal, acai, 1)
    plan(meal, :monday)
    preview = ShoppingListPreviewSerializer.call(ShoppingListCalculator.new(household: household, menu_id: @menu.id))
    assert_equal %w[Zucchini Açaí Apples], preview["items"].pluck("name")
    assert_equal [[meal.id]], preview["items"].pluck("meal_ids").uniq
    assert_equal ShoppingCategory.catalog.as_json, preview["categories"]
  end

  test "the digest changes with the lines and the people count only" do
    rice = create_ingredient("Rice")
    meal = recipe(rice, [[100, :g]])
    plan(meal, :monday)
    digest = -> { ShoppingListCalculator.new(household: household, menu_id: @menu.reload.id).digest }
    original = digest.call
    assert_equal original, digest.call

    meal.update!(name: "Renamed recipe")
    assert_equal original, digest.call
    @menu.update!(people_count: 2)
    assert_not_equal original, digest.call
    @menu.update!(people_count: 1)
    meal.meal_ingredients.sole.update!(quantity: 150)
    assert_not_equal original, digest.call
  end

  private

  def recipe(ingredient, rows, servings: 1)
    meal = create_meal("Recipe #{Meal.count}", :dinner, servings: servings)
    rows.each { |quantity, unit| add_recipe_row(meal, ingredient, quantity, unit) }
    meal
  end

  def plan(meal, *weekdays)
    weekdays.each { |weekday| schedule_meal(@menu, meal, weekday: weekday) }
  end

  # The single line, or the line for an ingredient, with decimals as text.
  def line(ingredient = nil)
    lines = ShoppingListCalculator.new(household: household, menu_id: @menu.id).lines
    found = ingredient ? lines.find { |entry| entry[:ingredient_id] == ingredient.id } : lines.sole
    found.merge(quantity: Quantity.decimal_text(found[:quantity]), needed_quantity: Quantity.decimal_text(found[:needed_quantity]))
  end
end
