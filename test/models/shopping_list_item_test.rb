require "test_helper"

class ShoppingListItemTest < ActiveSupport::TestCase
  setup do
    @rice = create_listed_ingredient("Rice")
    list = create_menu.create_shopping_list!(people_count: 1)
    @item = list.items.create!(ingredient: @rice, quantity: 1, unit: "cup")
  end

  test "the database requires an ingredient, a quantity, and a known unit" do
    { { ingredient_id: nil } => PG::NotNullViolation, { quantity: nil } => PG::NotNullViolation,
      { unit: nil } => PG::NotNullViolation, { unit: "can" } => PG::CheckViolation }.each do |attributes, violation|
      error = assert_raises(ActiveRecord::StatementInvalid, attributes.inspect) do
        ShoppingListItem.transaction(requires_new: true) { ShoppingListItem.where(id: @item.id).update_all(attributes) }
      end
      assert_instance_of violation, error.cause
    end
  end

  test "deleting the ingredient deletes its items" do
    @rice.destroy!

    assert_not ShoppingListItem.exists?(@item.id)
  end
end
