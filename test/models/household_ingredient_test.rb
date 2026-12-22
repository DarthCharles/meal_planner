require "test_helper"

class HouseholdIngredientTest < ActiveSupport::TestCase
  include QueryCounter

  setup do
    @tuna = create_listed_ingredient("Tuna")
  end

  test "a package needs all three fields, and other answers store none" do
    answer = household.household_ingredients.build(ingredient: @tuna, buy_by: "package")
    assert_not answer.valid?
    HouseholdIngredient::PACKAGE_FIELDS.each { |field| assert answer.errors.added?(field, :blank), field }

    answer.assign_attributes(package_name: " CAN ", package_size: 140, package_size_unit: " G ", brand: "  Dolores ")
    assert answer.valid?
    assert_equal %w[can g Dolores], [answer.package_name, answer.package_size_unit, answer.brand]

    answer.assign_attributes(buy_by: "weight", brand: " ")
    assert answer.valid?
    assert_equal [nil, nil, nil, nil], [answer.package_name, answer.package_size, answer.package_size_unit, answer.brand]
  end

  test "rejects unknown codes, unusable numbers, and another household's addition" do
    package = { buy_by: "package", package_name: "can", package_size: 1, package_size_unit: "g" }
    { buy_by: "volume", package_name: "crate", package_size_unit: "cup", package_size: 0,
      grams_per_cup: Quantity::MAXIMUM + 1, grams_per_piece: "abc", brand: "a" * 121 }.each do |field, value|
      answer = household.household_ingredients.build(ingredient: @tuna, **package, field => value)
      assert_not answer.valid?, field
      assert answer.errors[field].present?, field
    end

    addition = create_ingredient("Salsa", household: create_household(name: "Other"))
    assert_not household.household_ingredients.build(ingredient: addition).valid?
  end

  test "the database enforces the answer's rules when validations are bypassed" do
    answer = create_buying(@tuna)
    [
      { buy_by: "volume" }, { buy_by: "package" }, { buy_by: "package", package_name: "can", package_size: 140 },
      { package_name: "can" }, { buy_by: "package", package_name: "can", package_size: 0, package_size_unit: "g" },
      { grams_per_cup: -1 }, { grams_per_piece: 0 }, "brand = ' '"
    ].each do |attributes|
      error = assert_raises(ActiveRecord::StatementInvalid, attributes.inspect) do
        HouseholdIngredient.transaction(requires_new: true) { HouseholdIngredient.where(id: answer.id).update_all(attributes) }
      end
      assert_instance_of PG::CheckViolation, error.cause
    end
    assert_raises(ActiveRecord::RecordNotUnique) do
      HouseholdIngredient.transaction(requires_new: true) do
        HouseholdIngredient.create!(household: household, ingredient: @tuna)
      end
    end
  end

  test "buying_for answers for every ingredient with one query" do
    rice = create_listed_ingredient("Rice")
    saved = create_buying(@tuna, buy_by: "piece")
    create_buying(rice, household: create_household(name: "Other"), buy_by: "weight")
    fresh = Household.find(household.id)

    answers = nil
    assert_equal 1, count_selects { answers = [fresh.buying_for(@tuna), fresh.buying_for(rice)] }

    assert_equal saved, answers.first
    empty = answers.last
    assert empty.new_record?
    assert_equal [household.id, rice.id, nil, false],
      [empty.household_id, empty.ingredient_id, empty.buy_by, empty.omit_from_shopping_list]
    assert_equal [saved.id], fresh.household_ingredients.map(&:id)
  end

  test "an answer saved through the household comes back on the same object" do
    answer = household.buying_for(@tuna)
    household.save!
    assert answer.new_record?
    assert_empty household.household_ingredients

    answer.buy_by = "piece"
    household.save_buying!(answer)
    assert_equal answer, household.buying_for(@tuna)

    saved = household.buying_for(@tuna)
    saved.brand = "Dolores"
    household.save_buying!(saved)
    assert_equal ["piece", "Dolores"], household.buying_for(@tuna).values_at(:buy_by, :brand)

    saved.buy_by = "volume"
    assert_raises(ActiveRecord::RecordInvalid) { household.save_buying!(saved) }
    assert_equal "piece", HouseholdIngredient.find(answer.id).buy_by
  end

  test "the recipe and shopping row preloads include the household's answers" do
    create_buying(@tuna, buy_by: "piece")
    meal = create_meal("Salad", :lunch)
    add_recipe_row(meal, @tuna, 1, :piece)
    menu = create_menu
    schedule_meal(menu, meal, weekday: :monday)

    recipe = Meal.with_recipe.find(meal.id)
    assert_equal 0, count_selects { recipe.meal_ingredients.each { |row| recipe.household.buying_for(row.ingredient) } }

    rows = Menu.with_shopping_rows.find(menu.id)
    assert_equal 0, count_selects {
      rows.slots.flat_map { |slot| slot.meal.meal_ingredients }.each { |row| rows.household.buying_for(row.ingredient) }
    }
  end

  test "a recipe row in packages needs the household to buy the ingredient in packages" do
    meal = create_meal("Salad", :lunch)
    row = meal.meal_ingredients.build(ingredient: @tuna, quantity: 1r, unit: "package", position: 0)
    assert_not row.valid?
    assert row.errors.added?(:unit, :package_size_unknown)

    create_buying(@tuna, buy_by: "package", package_name: "can", package_size: 140, package_size_unit: "g")
    assert row.valid?
  end
end
