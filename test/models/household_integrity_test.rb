require "test_helper"

class HouseholdIntegrityTest < ActiveSupport::TestCase
  setup do
    @other = create_household
    @menu = create_menu
    @meal = create_meal("Soup", :lunch)
    @foreign_meal = create_meal("Soup", :lunch, household: @other)
  end

  test "recipes and slots reject cross-household associations" do
    ingredient = create_ingredient("Onion", household: @other)
    row = @meal.meal_ingredients.build(ingredient: ingredient, quantity: 1, unit: "g", position: 0)
    slot = @menu.slots.build(meal: @foreign_meal, weekday: 1, meal_type: "lunch")

    assert_not row.valid?
    assert row.errors.of_kind?(:ingredient, :invalid)
    assert_not slot.valid?
    assert slot.errors.of_kind?(:meal, :invalid)
  end

  test "checklist reads filter foreign meal ids written without validations" do
    schedule_meal(@menu, @meal, weekday: :monday, meal_type: :lunch)
    add_recipe_row(@meal, "Onion", 5)
    result, = ShoppingListService.new.start(household: household, menu_id: @menu.id)
    list = result.list
    item = list.items.sole
    ids = [@meal.id, @foreign_meal.id]

    # Write foreign meal IDs directly to bypass the shopping list service.
    list.update_columns(meals_without_ingredients: ids)
    item.update_columns(meal_ids: ids)
    check = ShoppingListService.new.check(household: household, menu_id: @menu.id, item_id: item.id, checked: true)
    assert check.item.checked?
    assert_equal ids, check.item.meal_ids
    assert_equal 2, check.version
    list.reload
    list.items.reload
    data = ShoppingListSerializer.call(result, household: household)
    assert_equal [@meal.id], data.fetch("meals_without_ingredients").pluck("id")
    assert_equal [@meal.id], data.fetch("items").sole.fetch("meal_ids")
    check = ShoppingListService::Check.new(item: item, version: list.version)
    assert_equal [@meal.id], ShoppingListItemCheckSerializer.call(check, household: household).dig("item", "meal_ids")
  end

  test "database enforces a single household per user and a single owner per household" do
    first = User.create!(issuer: "issuer", subject: "first")
    second = User.create!(issuer: "issuer", subject: "second")
    household.memberships.create!(user: first, role: "owner", joined_at: Time.current)

    assert_raises(ActiveRecord::RecordNotUnique) do
      Membership.transaction(requires_new: true) do
        @other.memberships.create!(user: first, role: "member", joined_at: Time.current)
      end
    end
    assert_raises(ActiveRecord::RecordNotUnique) do
      Membership.transaction(requires_new: true) do
        household.memberships.create!(user: second, role: "owner", joined_at: Time.current)
      end
    end
    invalid_role = assert_raises(ActiveRecord::StatementInvalid) do
      household.memberships.build(user: second, role: "admin", joined_at: Time.current).save!(validate: false)
    end
    assert_instance_of PG::CheckViolation, invalid_role.cause
  end
end
