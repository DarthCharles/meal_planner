require "test_helper"

class IngredientTest < ActiveSupport::TestCase
  test "cleans the name and rejects names equal after folding accents, case, and spaces" do
    ingredient = create_ingredient("  Cherry   tomato ")
    assert_equal ["Cherry tomato", "cherry tomato"], [ingredient.name, ingredient.normalized_name]

    duplicate = household.ingredients.build(name: " CHÉRRY tomato", buy_by: "piece")
    assert_not duplicate.valid?
    assert_equal [{ error: :taken, ingredient_id: ingredient.id }], duplicate.errors.details[:name]
  end

  test "requires known codes and a buy_by" do
    ingredient = household.ingredients.build(name: "New grocery")
    assert_equal "uncategorized", ingredient.shopping_category
    assert_not ingredient.valid?
    assert ingredient.errors[:buy_by].present?

    ingredient.buy_by = "weight"
    ShoppingCategory::CODES.each do |code|
      ingredient.shopping_category = code
      assert ingredient.valid?, code
    end
    { shopping_category: "seafood", buy_by: "kg", package_name: "crate", package_size_unit: "kg" }.each do |field, value|
      candidate = household.ingredients.build(name: "Candidate", buy_by: "weight", package_size: 1, package_size_unit: "g", field => value)
      assert_not candidate.valid?, field
      assert candidate.errors[field].present?, field
    end
  end

  test "packages need a name, and a package size needs its unit" do
    assert_not household.ingredients.build(name: "Tuna", buy_by: "package").valid?
    can = household.ingredients.build(name: "Tuna", buy_by: "package", package_name: " CAN ")
    assert can.valid?
    assert_equal "can", can.package_name

    half = household.ingredients.build(name: "Cream", buy_by: "weight", package_size: 200)
    assert_not half.valid?
    assert half.errors[:package_size_unit].present?

    [0, -1, Quantity::MAXIMUM + 1, "abc"].each do |invalid|
      ingredient = household.ingredients.build(name: "Milk", buy_by: "volume", grams_per_ml: invalid)
      assert_not ingredient.valid?, invalid.inspect
    end
  end

  test "the database enforces the buying constraints when validations are bypassed" do
    ingredient = create_ingredient("Tuna")
    [
      { buy_by: "kg" }, { buy_by: "package", package_name: nil }, { package_size: 140, package_size_unit: nil },
      { package_size: 0, package_size_unit: "g" }, { grams_per_ml: -1 }, { shopping_category: "seafood" }
    ].each do |attributes|
      error = assert_raises(ActiveRecord::StatementInvalid, attributes.inspect) do
        Ingredient.transaction(requires_new: true) { ingredient.update_columns(attributes) }
      end
      assert_instance_of PG::CheckViolation, error.cause
    end
  end
end
