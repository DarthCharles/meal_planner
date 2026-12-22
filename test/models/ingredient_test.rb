require "test_helper"

class IngredientTest < ActiveSupport::TestCase
  test "an addition stores its cleaned name in both languages" do
    ingredient = create_ingredient("  Cherry   tomato ")
    assert_equal ["Cherry tomato", "Cherry tomato", "cherry tomato", "cherry tomato"],
      ingredient.values_at(:name_es, :name_en, :normalized_name_es, :normalized_name_en)
    assert_equal "uncategorized", ingredient.shopping_category
    assert_not ingredient.listed?
  end

  test "an addition cannot take a listed name in either language or another addition's" do
    listed = create_listed_ingredient("Tuna", name_es: "Atún")
    addition = create_ingredient("Salsa")

    { "atun" => listed, "TUNA" => listed, " SÁLSA " => addition }.each do |name, holder|
      candidate = household.ingredients.build(name: name)
      assert_not candidate.valid?, name
      assert_equal [{ error: :taken, ingredient_id: holder.id }], candidate.errors.details[:name]
    end
    other = create_household(name: "Other")
    assert other.ingredients.build(name: "Salsa").valid?

    ["", "́", "a" * 121].each do |name|
      candidate = household.ingredients.build(name: name)
      assert_not candidate.valid?, name.inspect
      assert candidate.errors[:name].any?, name.inspect
    end
  end

  test "checks an addition's name only when it changes" do
    addition = create_ingredient("Atún")
    create_listed_ingredient("Tuna", name_es: "Atún")

    assert addition.update(shopping_category: "pantry")
    assert addition.update(name: "Atun")
    assert addition.update(name: "Sardina")
    assert_not addition.update(name: "Atún")
  end

  test "lists and additions of one household are visible to it, ordered by English name" do
    listed = create_listed_ingredient("Beans", name_es: "Frijoles")
    addition = create_ingredient("Árbol sauce")
    create_ingredient("Zucchini relish", household: create_household(name: "Other"))

    assert_equal [addition, listed], Ingredient.visible_to(household).by_name.to_a
    assert_equal [addition], household.ingredients.to_a
  end

  test "the database enforces the ingredient rules when validations are bypassed" do
    listed = create_listed_ingredient("Tuna")
    addition = create_ingredient("Salsa")
    [
      [listed, { code: nil }], [listed, { household_id: household.id }], [addition, { code: "salsa" }],
      [addition, { name_en: "Sauce" }], [addition, { synonyms_es: ["Mole"] }], [addition, { grams_per_cup: 1 }],
      [addition, { kcal_per_100g: 1 }], [listed, { name_es: " " }], [listed, { grams_per_piece: 0 }],
      [listed, { kcal_per_100g: -1 }], [listed, { shopping_category: "seafood" }]
    ].each do |ingredient, attributes|
      error = assert_raises(ActiveRecord::StatementInvalid, attributes.inspect) do
        Ingredient.transaction(requires_new: true) { Ingredient.where(id: ingredient.id).update_all(attributes) }
      end
      assert_instance_of PG::CheckViolation, error.cause
    end

    other = create_listed_ingredient("Cod")
    [{ code: listed.code }, { normalized_name_es: listed.normalized_name_es },
      { normalized_name_en: listed.normalized_name_en }].each do |attributes|
      assert_raises(ActiveRecord::RecordNotUnique, attributes.inspect) do
        Ingredient.transaction(requires_new: true) { other.update_columns(attributes) }
      end
    end
  end

  test "deleting an ingredient deletes its answers, and a recipe row keeps it" do
    ingredient = create_ingredient("Salsa")
    answer = create_buying(ingredient, buy_by: "weight")
    used = create_ingredient("Onion")
    add_recipe_row(create_meal("Soup", :lunch), used, 1)

    ingredient.destroy!

    assert_not HouseholdIngredient.exists?(answer.id)
    assert_raises(ActiveRecord::DeleteRestrictionError) { used.destroy! }
  end
end
