require "test_helper"

class MealIngredientTest < ActiveSupport::TestCase
  setup do
    @meal = create_meal("Soup", :lunch)
    @carrot = create_ingredient("Carrot", buy_by: "piece")
  end

  test "stores quantities as reduced fractions and formats canonical text" do
    row = add_recipe_row(@meal, @carrot, "⅓", :cup, note: "  chopped ")
    assert_equal [1, 3], [row.quantity_numerator, row.quantity_denominator]
    assert_equal "1/3", MealIngredientSerializer.call(row)["quantity"]
    assert_equal "chopped", row.note

    row.update!(quantity: Rational(6, 4), note: " ")
    assert_equal [[3, 2], nil], [[row.quantity_numerator, row.quantity_denominator], row.note]
    assert_equal "1.5", MealIngredientSerializer.call(row)["quantity"]
  end

  test "rejects missing or out-of-bound quantities and unknown units" do
    [nil, 0, Rational(-1), Quantity::MAXIMUM + 1].each do |quantity|
      row = @meal.meal_ingredients.build(ingredient: @carrot, unit: "g", position: 0, quantity: quantity)
      assert_not row.valid?, quantity.inspect
      assert row.errors[:quantity].present?
    end
    assert_not @meal.meal_ingredients.build(ingredient: @carrot, unit: "can", position: 0, quantity: 1).valid?
  end

  test "a package row needs the ingredient's package size" do
    row = @meal.meal_ingredients.build(ingredient: @carrot, unit: "package", position: 0, quantity: 1)
    assert_not row.valid?
    assert row.errors.added?(:unit, :package_size_unknown)

    tuna = create_ingredient("Tuna", buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    row = add_recipe_row(@meal, tuna, "1/2", :package)
    assert_equal "can", MealIngredientSerializer.call(row)["package_name"]
  end

  test "positions are unique within a meal and ingredients in use cannot be deleted" do
    add_recipe_row(@meal, @carrot, 1, :piece)
    assert_raises(ActiveRecord::RecordNotUnique) do
      MealIngredient.transaction(requires_new: true) do
        MealIngredient.create!(meal: @meal, ingredient: @carrot, quantity: 1, unit: "g", position: 0)
      end
    end
    assert_raises(ActiveRecord::DeleteRestrictionError) { @carrot.destroy! }
    error = assert_raises(ActiveRecord::StatementInvalid) { @carrot.delete }
    assert_instance_of PG::RestrictViolation, error.cause
  end
end
