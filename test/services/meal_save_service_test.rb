# frozen_string_literal: true

require "test_helper"

class MealSaveServiceTest < ActiveSupport::TestCase
  DOCUMENT = { name: "Stew", servings: 2, meal_types: ["dinner"] }.freeze

  setup do
    @onion = create_ingredient("Cebolla")
  end

  test "reports every field error of the meal and its rows at once and writes nothing" do
    meal = create_meal("Soup", :lunch)
    error = assert_raises(ApplicationError) do
      save(meal, name: " ", servings: 0, meal_types: ["brunch"], preferred_days: ["funday"], ingredients: [
        { name: "Carrot", quantity: 0, unit: "g" },
        { ingredient_id: @onion.id, quantity: 1, unit: "cans" },
        { ingredient_id: SecureRandom.uuid_v7, name: "Both", quantity: 1, unit: "g" }
      ])
    end
    assert_equal "validation_failed", error.code
    assert_equal %w[name servings meal_types preferred_days ingredients[0].quantity ingredients[1].unit ingredients[2]],
      error.fields.keys
    assert_equal ["Soup", ["lunch"]], [meal.reload.name, meal.meal_types]
    assert_nil Ingredient.find_by(normalized_name: "carrot")
  end

  test "a new ingredient's own errors are reported under the row that names it" do
    error = assert_raises(ApplicationError) do
      save(household.meals.build, ingredients: [{ name: "Shrimp", quantity: 1, unit: "g", shopping_category: "seafood" },
        { name: "shrimp", quantity: 1, unit: "package" }])
    end
    assert_equal [{ code: "inclusion" }], error.fields.fetch("ingredients[0].shopping_category")
    assert_equal [{ code: "package_size_unknown" }], error.fields.fetch("ingredients[1].unit")
  end

  test "the document replaces the whole meal: omitted fields take their empty values" do
    meal = create_meal("Soup", :lunch, preferred_days: [:monday], instructions: "Warm", recipe_url: "https://example.com")
    add_recipe_row(meal, @onion, 100)

    saved = save(meal, name: "Soup", meal_types: ["dinner"]).meal
    assert_equal [nil, nil, [], ["dinner"], []],
      [saved.instructions, saved.recipe_url, saved.preferred_days, saved.meal_types, saved.meal_ingredients.to_a]
  end

  test "a recipe without rows warns no_ingredients and saves" do
    result = save(household.meals.build, ingredients: [])
    assert result.meal.persisted?
    assert_equal [{ code: "no_ingredients" }], result.warnings
  end

  test "rows of one ingredient warn when neither unit nor note tells them apart" do
    warnings = save(household.meals.build, ingredients: [
      row(@onion, 100), row(@onion, 50, note: " "), row(@onion, 1, unit: "piece"), row(@onion, 20, note: "for the sauce"),
      { name: "Ajo", quantity: 1, unit: "piece" }, { name: "ajo", quantity: 2, unit: "piece" }
    ]).warnings
    assert_equal [{ code: "duplicate_ingredient", rows: [0, 1] }, { code: "duplicate_ingredient", rows: [4, 5] }],
      warnings.select { |warning| warning[:code] == "duplicate_ingredient" }
  end

  test "amounts outside the unit's likely range warn unlikely_amount" do
    amounts = [["0.5", "g"], ["1", "g"], ["5", "kg"], ["6", "kg"], ["20", "cup"], ["21", "tablespoon"], ["51", "piece"]]
    warnings = save(household.meals.build, ingredients: amounts.map { |quantity, unit| row(@onion, quantity, unit: unit) }).warnings
    assert_equal [0, 3, 5, 6], warnings.select { |warning| warning[:code] == "unlikely_amount" }.pluck(:row)
  end

  test "a new ingredient whose name extends or is extended by a catalog name as whole words warns" do
    red_onion = create_ingredient("Cebolla morada")
    create_ingredient("Cebollín")
    warnings = save(household.meals.build, ingredients: [
      { name: "Cebolla blanca", quantity: 1, unit: "piece" },
      { name: "Cebolla blanca", quantity: 2, unit: "piece", note: "picada" },
      { name: "Cebolla morada grande", quantity: 1, unit: "piece" },
      { name: "Ceboll", quantity: 1, unit: "piece" },
      { name: "Tomate", quantity: 1, unit: "piece" }
    ]).warnings
    assert_equal [
      { code: "similar_ingredient_created", row: 0, ingredient_ids: [@onion.id] },
      { code: "similar_ingredient_created", row: 2, ingredient_ids: [@onion.id, red_onion.id] }
    ], warnings.select { |warning| warning[:code] == "similar_ingredient_created" }

    blank = save(household.meals.build, name: "Salad", ingredients: [{ name: "Cebolla roja", quantity: 1, unit: "piece" }])
    assert_equal [@onion.id], blank.warnings.sole.fetch(:ingredient_ids)
  end

  test "rows a shopping list cannot count in the buying unit warn cannot_convert" do
    milk = create_ingredient("Leche", buy_by: "volume")
    salt = create_ingredient("Sal", omit_from_shopping_list: true)
    warnings = save(household.meals.build, ingredients: [
      row(@onion, 1, unit: "piece"), row(milk, 1, unit: "cup"), row(milk, 100, unit: "g"), row(salt, 1, unit: "piece"),
      { name: "Papa", quantity: 1, unit: "kg" }, { name: "papa", quantity: 2, unit: "piece" }
    ]).warnings
    assert_equal [0, 2, 5], warnings.select { |warning| warning[:code] == "cannot_convert" }.pluck(:row)

    @onion.update!(grams_per_piece: 150)
    assert_empty save(household.meals.build, name: "Other", ingredients: [row(@onion, 1, unit: "piece")]).warnings
  end

  private

  def save(meal, **document)
    MealSaveService.new.call(household: household, meal_id: meal.id,
      attributes: DOCUMENT.merge(document).with_indifferent_access)
  end

  def row(ingredient, quantity, unit: "g", note: nil)
    { ingredient_id: ingredient.id, quantity: quantity, unit: unit, note: note }
  end
end
