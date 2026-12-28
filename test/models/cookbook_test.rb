require "test_helper"

# Checks the exact rounding rules independently of the recipes in the catalog.
class CookbookTest < ActiveSupport::TestCase
  test "rounds scaled amounts by unit and original amount" do
    examples = [
      ["piece", "3", "2"],
      ["piece", "1", "1"],
      ["piece", "2 1/2", "1.25"],
      ["piece", "3/4", "0.5"],
      ["piece", "1/8", "0.25"],
      ["g", "94", "45"],
      ["g", "110", "60"],
      ["g", "1", "5"],
      ["ml", "96", "50"],
      ["ml", "100", "50"],
      ["ml", "110", "60"],
      ["ml", "1", "5"],
      ["cup", "1 1/3", "0.75"],
      ["teaspoon", "1/8", "0.25"]
    ]
    recipe = { servings: 4, ingredients: examples.map { |unit, original, _| { unit: unit, quantity: original } } }
    scaled = Cookbook.scale(recipe, servings: 2)

    assert_equal 2, scaled.fetch(:servings)
    assert_equal examples.map(&:last), scaled.fetch(:ingredients).map { |row| Quantity.format(row.fetch(:quantity)) }
  end

  test "keeps the file's exact quantities at the original serving count" do
    recipe = { servings: 4, ingredients: [{ unit: "g", quantity: "17" }, { unit: "piece", quantity: "1/3" }] }
    scaled = Cookbook.scale(recipe, servings: 4)

    assert_equal [Rational(17), Rational(1, 3)], scaled.fetch(:ingredients).pluck(:quantity)
  end
end
