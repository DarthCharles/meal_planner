# frozen_string_literal: true

require "test_helper"

class IngredientMergeServiceTest < ActiveSupport::TestCase
  setup do
    @source = create_ingredient("Atun", buy_by: "weight", shopping_category: "pantry", grams_per_piece: 140, grams_per_ml: 1)
    @target = create_ingredient("Atún en agua", buy_by: "weight", grams_per_ml: 2)
  end

  test "moves every recipe row, including archived meals', and deletes the source" do
    salad = create_meal("Salad", :lunch)
    old = create_meal("Old sandwich", :lunch).tap(&:archive!)
    rows = [add_recipe_row(salad, @source, 100), add_recipe_row(salad, @target, 50), add_recipe_row(old, @source, 1, :piece)]

    result = merge
    assert_equal [@target.id] * 3, rows.map { |row| row.reload.ingredient_id }
    assert_not Ingredient.exists?(@source.id)
    assert_equal @target.id, result.ingredient.id
    assert result.ingredient.association(:meals).loaded?
    assert_equal [old.id, salad.id].sort, result.ingredient.meals.map(&:id).sort
  end

  test "the target keeps its buying fields and takes only the equivalences and category it lacks" do
    package_source = create_ingredient("Tuna can", buy_by: "package", package_name: "can", package_size: 140,
      package_size_unit: "g", shopping_category: "deli")
    merge(id: package_source.id) # Fills the category; keeps buy_by weight and no package.
    @target.reload
    assert_equal ["weight", nil, nil, "deli"],
      [@target.buy_by, @target.package_name, @target.package_size, @target.shopping_category]

    merge # Category is set now, so pantry does not replace deli.
    @target.reload
    assert_equal [140, 2, "deli"], [@target.grams_per_piece, @target.grams_per_ml, @target.shopping_category]
  end

  test "shared list items move unless the list already has an item for the target" do
    menu_a, menu_b = create_menu(Date.new(2026, 11, 16)), create_menu(Date.new(2026, 11, 23))
    moves = item(menu_a, @source)
    stays = item(menu_b, @source)
    item(menu_b, @target)

    merge
    assert_equal @target.id, moves.reload.ingredient_id
    assert_nil stays.reload.ingredient_id
    assert_equal "Atun", stays.name
  end

  test "warns for moved rows the target cannot count in its buying unit" do
    meal = create_meal("Salad", :lunch)
    add_recipe_row(meal, @target, 1, :piece)
    add_recipe_row(meal, @source, 100)
    add_recipe_row(meal, @source, 1, :cup)
    @target.update!(grams_per_ml: nil)
    @source.update!(grams_per_ml: nil)

    assert_equal [{ code: "cannot_convert", meal_id: meal.id, row: 2 }], merge.warnings

    other = create_ingredient("Sal", omit_from_shopping_list: true)
    leftover = create_ingredient("Sal fina")
    add_recipe_row(meal, leftover, 1, :cup)
    assert_empty merge(id: leftover.id, into_id: other.id).warnings
  end

  test "refuses a merge into itself, then unknown ingredients, and changes nothing" do
    row = add_recipe_row(create_meal("Salad", :lunch), @source, 100)

    error = assert_raises(ApplicationError) { merge(into_id: @source.id) }
    assert_equal ["same_ingredient", :invalid], [error.code, error.kind]
    [{ into_id: SecureRandom.uuid_v7 }, { id: "1" }].each do |ids|
      error = assert_raises(ApplicationError) { merge(**ids) }
      assert_equal ["ingredient_not_found", :not_found], [error.code, error.kind]
    end
    assert_equal @source.id, row.reload.ingredient_id
    assert_equal "uncategorized", @target.reload.shopping_category
  end

  test "rows measured in packages need a target with a package size" do
    can = create_ingredient("Tuna can", buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    meal = create_meal("Salad", :lunch)
    row = add_recipe_row(meal, can, 2, :package)

    error = assert_raises(ApplicationError) { merge(id: can.id) }
    assert_equal ["package_size_required", { meal_ids: [meal.id] }], [error.code, error.details]
    assert_equal can.id, row.reload.ingredient_id

    @target.update!(package_size: 160, package_size_unit: "g")
    merge(id: can.id)
    assert_equal @target.id, row.reload.ingredient_id
  end

  private

  def merge(id: @source.id, into_id: @target.id) = IngredientMergeService.new.call(household: household, id: id, into_id: into_id)

  def item(menu, ingredient)
    list = ShoppingList.find_or_create_by!(menu: menu) { |new_list| new_list.people_count = 1 }
    list.items.create!(ingredient: ingredient, name: ingredient.name, shopping_category: ingredient.shopping_category,
      status: "calculated")
  end
end
