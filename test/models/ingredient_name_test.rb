require "test_helper"

class IngredientNameTest < ActiveSupport::TestCase
  test "cleans whitespace and folds accents and case for identity" do
    assert_equal "Crème fraîche", IngredientName.clean("  Crème   fraîche ")
    assert_equal "creme fraiche", IngredientName.normalize("  CRÈME   fraîche ")
    assert_equal IngredientName.normalize("Jalapeño"), IngredientName.normalize("jalapeno")
    assert_equal "pinata 🍍", IngredientName.normalize("Piñata 🍍")
  end
end
