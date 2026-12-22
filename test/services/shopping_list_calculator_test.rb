require "test_helper"

class ShoppingListCalculatorTest < ActiveSupport::TestCase
  setup do
    @menu = create_menu(Date.new(2026, 11, 16))
  end

  test "sums rows exactly across slots, scaled by people and servings" do
    chicken = bought("Chicken", buy_by: "weight")
    meal = recipe(chicken, [["0.5", :kg], [300, :g]], servings: 4)
    @menu.update!(people_count: 2)
    plan(meal, :monday, :tuesday)
    schedule_meal(create_menu(Date.new(2026, 11, 23)), meal, weekday: :monday)
    assert_equal ["800", "g", false], amount
  end

  BAG = { buy_by: "package", package_name: "bag", package_size: 1, package_size_unit: "kg" }.freeze
  RICE = { grams_per_cup: 185 }.freeze

  # Worked examples: the food's own weights, how it is bought, what the recipes
  # need, and what the list shows.
  {
    "1: 200 g and 1 cup of rice in a 1 kg bag" => [RICE, BAG, [[200, :g], [1, :cup]], ["1", "package", true]],
    "2: 4½ cups of rice in a 1 kg bag" => [RICE, BAG, [["4½", :cup]], ["1", "package", true]],
    "3: 900 g of onion by the piece" => [{ grams_per_piece: 150 }, { buy_by: "piece" }, [[900, :g]], ["6", "piece", true]],
    "4: 6 limes by the piece" => [{}, { buy_by: "piece" }, [[6, :piece]], ["6", "piece", false]],
    "5: 1,500 ml of milk in a 1 l bottle" => [{}, { buy_by: "package", package_name: "bottle", package_size: 1,
      package_size_unit: "l" }, [[1500, :ml]], ["2", "package", false]],
    "6: 1 tablespoon of mayonnaise in a 390 g jar" => [{ grams_per_cup: 220 }, { buy_by: "package",
      package_name: "jar", package_size: 390, package_size_unit: "g" }, [[1, :tablespoon]], ["1", "package", true]],
    "7: 980 g of ground beef by weight" => [{}, { buy_by: "weight" }, [[980, :g]], ["1", "kg", false]],
    "8: 200 g and 1 cup of a food without a cup weight in a 1 kg bag" => [{}, BAG, [[200, :g], [1, :cup]],
      ["1", "package", true]],
    "9: 2 cups of rice with no answer" => [RICE, nil, [[2, :cup]], ["2", "cup", false]]
  }.each do |name, (weights, answer, rows, expected)|
    test "#{name}" do
      ingredient = create_listed_ingredient("Food", **weights)
      create_buying(ingredient, **answer) if answer
      plan(recipe(ingredient, rows), :monday)
      assert_equal expected, amount
      package_name = expected[1] == "package" ? answer[:package_name] : nil
      assert_equal [expected[1], package_name], [line.unit, line.package_name]
    end
  end

  test "a cup weighs the household's correction, else the food's weight, else 240 g" do
    rice = create_listed_ingredient("Rice", grams_per_cup: 185)
    spinach = create_listed_ingredient("Spinach")
    correction = create_buying(rice, buy_by: "weight", grams_per_cup: 100)
    create_buying(spinach, buy_by: "weight")
    plan(recipe(rice, [[2, :cup]]), :monday)
    plan(recipe(spinach, [[2, :cup]]), :tuesday)
    assert_equal ["200", "g", true], amount(rice)
    assert_equal ["500", "g", true], amount(spinach)

    correction.grams_per_cup = nil
    household.save_buying!(correction)
    assert_equal ["400", "g", true], amount(rice)
  end

  test "a piece weighs the household's correction, else the food's weight, else 100 g" do
    onion = create_listed_ingredient("Onion", grams_per_piece: 150)
    mango = create_listed_ingredient("Mango")
    correction = create_buying(onion, buy_by: "weight", grams_per_piece: 80)
    create_buying(mango, buy_by: "weight")
    plan(recipe(onion, [[10, :piece]]), :monday)
    plan(recipe(mango, [[10, :piece]]), :tuesday)
    assert_equal ["800", "g", true], amount(onion)
    assert_equal ["1", "kg", true], amount(mango)

    correction.grams_per_piece = nil
    household.save_buying!(correction)
    assert_equal ["1.5", "kg", true], amount(onion)
  end

  test "weight rounds up to 50 g and switches to kg only after rounding" do
    beef = bought("Beef", buy_by: "weight")
    meal = recipe(beef, [[1, :g]])
    plan(meal, :monday)
    row = meal.meal_ingredients.sole
    { 1 => ["50", "g"], 50 => ["50", "g"], 51 => ["100", "g"], 950 => ["950", "g"], 951 => ["1", "kg"],
      1000 => ["1", "kg"], 1001 => ["1.05", "kg"] }.each do |grams, expected|
      row.update!(quantity: grams)
      assert_equal expected, amount.first(2), grams
    end
  end

  test "pieces and packages round exact sums up once" do
    onion = bought("Onion", buy_by: "piece")
    meal = recipe(onion, [["⅔", :piece]])
    plan(meal, :monday, :tuesday, :wednesday)
    assert_equal ["2", "piece", false], amount

    meal.meal_ingredients.sole.update!(quantity: Rational(1001, 1000))
    assert_equal ["4", "piece", false], amount

    tuna = bought("Tuna", buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    plan(recipe(tuna, [["½", :package], [140, :g]]), :thursday)
    assert_equal ["2", "package", false], amount(tuna)
  end

  test "cup and piece weights convert into pieces and packages" do
    corn = bought("Corn", buy_by: "piece", grams_per_piece: 100, grams_per_cup: 150)
    plan(recipe(corn, [[1, :cup]]), :monday)
    assert_equal ["2", "piece", true], amount(corn)

    eggs = bought("Eggs", buy_by: "package", package_name: "box", package_size: 12,
      package_size_unit: "piece", grams_per_piece: 50)
    plan(recipe(eggs, [[700, :g]]), :tuesday)
    assert_equal ["2", "package", true], amount(eggs)
  end

  test "volumes bought in volume packages convert exactly" do
    oil = bought("Oil", buy_by: "package", package_name: "bottle", package_size: 150, package_size_unit: "ml")
    plan(recipe(oil, [[1, :tablespoon], [3, :teaspoon], ["½", :cup]]), :monday)
    assert_equal ["1", "package", false], amount
  end

  test "an unanswered ingredient keeps a shared unit, otherwise grams or millilitres, without rounding up" do
    flour = create_ingredient("Flour")
    meal = recipe(flour, [["⅓", :cup]])
    plan(meal, :monday)
    assert_equal ["0.333", "cup", false], amount

    add_recipe_row(meal, flour, 1, :tablespoon)
    assert_equal ["95", "ml", false], amount

    add_recipe_row(meal, flour, "1.2", :kg)
    assert_equal ["1295", "g", true], amount

    meal.meal_ingredients.destroy_all
    add_recipe_row(meal, flour, 1, :kg)
    add_recipe_row(meal, flour, 1, :g)
    assert_equal ["1001", "g", false], amount
  end

  test "an unanswered ingredient converts pieces through the piece weight" do
    mango = create_listed_ingredient("Mango", grams_per_piece: 200)
    plan(recipe(mango, [[1, :piece], [1, :cup]]), :monday)
    assert_equal ["440", "ml", true], amount
  end

  test "ingredients left off the list, empty recipes, and tiny amounts" do
    salt = bought("Salt", omit_from_shopping_list: true)
    flour = create_ingredient("Flour")
    yeast = create_ingredient("Yeast")
    meal = recipe(flour, [[1, :g]], servings: 3)
    add_recipe_row(meal, salt, 5)
    add_recipe_row(meal, yeast, "0.000001")
    empty = create_meal("Empty recipe", :lunch)
    plan(meal, :monday, :tuesday)
    schedule_meal(@menu, empty, weekday: :monday, meal_type: :lunch)

    calculator = ShoppingListCalculator.new(household: household, menu_id: @menu.id)
    assert_equal [["Flour", "0.667"], ["Yeast", "0.001"]], calculator.lines.map { |entry| [entry.ingredient.name_en, Quantity.decimal_text(entry.quantity)] }.sort
    assert_equal [empty.id], calculator.meals_without_ingredients
  end

  test "two households get their own lists from their own answers to a listed ingredient" do
    rice = create_listed_ingredient("Rice", grams_per_cup: 185)
    create_buying(rice, buy_by: "weight", brand: "Ours")
    other = create_household
    create_buying(rice, household: other, buy_by: "package", package_name: "bag", package_size: 1,
      package_size_unit: "kg", brand: "Theirs")
    other_menu = create_menu(household: other)
    plan(recipe(rice, [[2, :cup]]), :monday)
    meal = create_meal("Recipe", :dinner, household: other)
    add_recipe_row(meal, rice, 2, :cup)
    schedule_meal(other_menu, meal, weekday: :monday)

    ours = line
    theirs = ShoppingListCalculator.new(household: other, menu_id: other_menu.id).lines.sole
    assert_equal ["g", nil, "Ours"], [ours.unit, ours.package_name, ours.brand]
    assert_equal ["package", "bag", "Theirs"], [theirs.unit, theirs.package_name, theirs.brand]
  end

  test "the preview sorts by category, English name, and id, and lists the meals per line" do
    zucchini = create_ingredient("Zucchini", shopping_category: "produce")
    apples = create_listed_ingredient("Apples", name_es: "Manzanas", shopping_category: "frozen")
    acai = create_ingredient("Açaí", shopping_category: "frozen")
    meal = recipe(zucchini, [[1, :g]])
    add_recipe_row(meal, apples, 1)
    add_recipe_row(meal, acai, 1)
    plan(meal, :monday)
    preview = ShoppingListPreviewSerializer.call(ShoppingListCalculator.new(household: household, menu_id: @menu.id))
    assert_equal %w[Zucchini Açaí Apples], preview["items"].pluck("name_en")
    assert_equal %w[Zucchini Açaí Manzanas], preview["items"].pluck("name_es")
    assert_equal [[meal.id]], preview["items"].pluck("meal_ids").uniq
    assert_equal ShoppingCategory.catalog.as_json, preview["categories"]
  end

  test "the digest changes with the stored line fields and the people count only" do
    rice = create_ingredient("Rice")
    answer = create_buying(rice)
    meal = recipe(rice, [[100, :g]])
    plan(meal, :monday)
    digest = -> { ShoppingListCalculator.new(household: household, menu_id: @menu.reload.id).digest }
    original = digest.call
    assert_equal original, digest.call

    meal.update!(name: "Renamed recipe")
    rice.update!(name: "Renamed rice", shopping_category: "frozen")
    assert_equal original, digest.call
    answer.brand = "Valley"
    household.save_buying!(answer)
    assert_not_equal original, digest.call
    answer.brand = nil
    household.save_buying!(answer)
    @menu.update!(people_count: 2)
    assert_not_equal original, digest.call
    @menu.update!(people_count: 1)
    meal.meal_ingredients.sole.update!(quantity: 150)
    assert_not_equal original, digest.call
  end

  test "the digest ignores the order of a line's meals but not which meals they are" do
    rice = bought("Rice", buy_by: "weight")
    first, second, third = 3.times.map { recipe(rice, [[100, :g]]) }
    monday = schedule_meal(@menu, first, weekday: :monday)
    tuesday = schedule_meal(@menu, second, weekday: :tuesday)
    calculator = -> { ShoppingListCalculator.new(household: household, menu_id: @menu.reload.id) }
    original = calculator.call.digest

    monday.update!(meal: second)
    tuesday.update!(meal: first)
    assert_equal [second.id, first.id], calculator.call.lines.sole.meal_ids
    assert_equal original, calculator.call.digest

    tuesday.update!(meal: third)
    assert_not_equal original, calculator.call.digest
  end

  private

  # An addition with the household's buying answer.
  def bought(name, **answer)
    create_ingredient(name).tap { |ingredient| create_buying(ingredient, **answer) }
  end

  def recipe(ingredient, rows, servings: 1)
    meal = create_meal("Recipe #{Meal.count}", :dinner, servings: servings)
    rows.each { |quantity, unit| add_recipe_row(meal, ingredient, quantity, unit) }
    meal
  end

  def plan(meal, *weekdays)
    weekdays.each { |weekday| schedule_meal(@menu, meal, weekday: weekday) }
  end

  # The single line, or the line for an ingredient.
  def line(ingredient = nil)
    lines = ShoppingListCalculator.new(household: household, menu_id: @menu.id).lines
    ingredient ? lines.find { |entry| entry.ingredient_id == ingredient.id } : lines.sole
  end

  # [quantity as text, unit, approximate]
  def amount(ingredient = nil)
    found = line(ingredient)
    [Quantity.decimal_text(found.quantity), found.unit, found.approximate]
  end
end
