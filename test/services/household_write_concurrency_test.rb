require "test_helper"

# Holds one writer open while a second session tries to write the same data.
class HouseholdWriteConcurrencyTest < ActiveSupport::TestCase
  include PostgreSQLConcurrency

  self.use_transactional_tests = false

  teardown do
    stop_database_workers
    purge_test_household(@household)
    purge_test_household(@other)
  end

  test "two edits expecting the same slot meal leave one winner and one stale edit" do
    menu = create_menu
    original = create_meal("Original", :dinner)
    first = create_meal("First replacement", :dinner)
    second = create_meal("Second replacement", :dinner)
    slot = schedule_meal(menu, original, weekday: :monday)
    edit = ->(household, meal) do
      MenuSlotEditService.new.replace(household: household, menu_id: menu.id,
        slot_id: slot.id, expected_meal_id: original.id, meal_id: meal.id)
    end

    error = behind_household_write(-> { edit.call(household, first) }) do |current|
      edit.call(current, second)
    end

    assert_equal "stale_slot", error.code
    assert_equal first.id, slot.reload.meal_id
  end

  test "two recipe saves with the same name report a taken name for the second" do
    first = nil
    error = behind_household_write(-> { first = save_recipe(household, "Soup").meal }) do |current|
      save_recipe(current, " soup ")
    end

    assert_equal "validation_failed", error.code
    assert_equal [{ code: "taken", meal_id: first.id }], error.fields.fetch("name")
    assert_equal [first.id], household.meals.ids
  end

  test "two recipes naming the same new ingredient reuse the committed ingredient" do
    row = { name: "Red Onion", quantity: 5, unit: "g" }
    result = behind_household_write(-> { save_recipe(household, "Soup", row) }) do |current|
      save_recipe(current, "Salad", row.merge(name: " red onion "))
    end

    onion = household.ingredients.sole
    assert_equal [onion.id], result.meal.meal_ingredients.pluck(:ingredient_id)
    assert_equal [onion.id, onion.id], MealIngredient.where(meal_id: household.meals.select(:id)).pluck(:ingredient_id)
  end

  test "deleting an addition waits for a competing recipe save that uses it, and is refused" do
    onion = create_ingredient("Onion")
    row = { ingredient_id: onion.id, quantity: 5, unit: "g" }
    meal = nil

    error = behind_household_write(-> { meal = save_recipe(household, "Soup", row).meal }) do |current|
      IngredientService.new.destroy(household: current, id: onion.id)
    end

    assert_equal ["ingredient_in_use", { meal_ids: [meal.id] }], [error.code, error.details]
    assert Ingredient.exists?(onion.id)
  end

  test "a list started during a buying answer calculates using the committed answer" do
    onion = create_ingredient("Onion")
    menu = create_menu
    meal = create_meal("Soup", :dinner)
    add_recipe_row(meal, onion, 5, :piece)
    schedule_meal(menu, meal, weekday: :monday)

    answer = -> do
      IngredientBuyingService.new.call(household: household, id: onion.id,
        attributes: { buy_by: "package", package_name: "bag", package_size: "1", package_size_unit: "piece" })
    end
    result, created = behind_household_write(answer) do |current|
      ShoppingListService.new.start(household: current, menu_id: menu.id)
    end

    assert created
    assert_equal [["package", "bag"]], result.list.items.pluck(:unit, :package_name)
    refute ShoppingListService.new.read(household: household, menu_id: menu.id).stale
  end

  test "two creations of the same menu week return the saved menu and a conflict" do
    create_meal("Oatmeal", :breakfast)
    create_meal("Tacos", :lunch)
    create_meal("Soup", :dinner)
    date = Date.new(2026, 12, 7)
    menu = nil
    create = ->(current) { MenuGenerationService.new.create(household: current, week_start: date, today: date) }

    error = behind_household_write(-> { menu = create.call(household) }, &create)

    assert_equal "menu_exists", error.code
    assert_equal menu.id, error.details[:menu_id]
    assert_equal [menu.id], household.menus.ids
  end

  test "a write in another household finishes while this one is locked" do
    @other = create_household
    other_id = @other.id

    Household.transaction do
      Household.lock("FOR NO KEY UPDATE").find(household.id)
      worker, = on_separate_connection { save_recipe(Household.find(other_id), "Soup") }
      assert_equal other_id, worker_result(worker).meal.household_id
    end
  end

  private

  def behind_household_write(first, &second)
    household_id = household.id
    worker = nil
    Household.transaction do
      Household.lock("FOR NO KEY UPDATE").find(household_id)
      first.call
      worker, pid = on_separate_connection do
        second.call(Household.find(household_id))
      rescue ApplicationError => error
        error
      end
      assert_waiting_for_lock(worker, pid, "FOR NO KEY UPDATE")
    end
    worker_result(worker)
  end

  def save_recipe(household, name, *rows)
    MealSaveService.new.call(household: household,
      attributes: { name: name, servings: 1, meal_types: ["dinner"], ingredients: rows })
  end
end
