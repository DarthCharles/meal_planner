require "test_helper"

class ApplicationRecordTest < ActiveSupport::TestCase
  test "find_uuid finds only whole UUIDs within the scope it is called on" do
    menu = create_menu(Date.new(2026, 11, 16))
    slot = schedule_meal(menu, create_meal("Soup", :lunch), weekday: :monday, meal_type: :lunch)
    other_menu = create_menu(Date.new(2026, 11, 23))

    assert_equal menu, Menu.find_uuid(menu.id)
    [menu.id.upcase, "#{menu.id}junk", "1", 1, nil, [menu.id], { id: menu.id }].each do |id|
      assert_nil Menu.find_uuid(id), id.inspect
    end
    assert_equal slot, menu.slots.find_uuid(slot.id)
    assert_nil other_menu.slots.find_uuid(slot.id)
  end

  test "find_uuid! raises the model's not-found code unless another is given" do
    error = assert_raises(ApplicationError) { ShoppingListItem.find_uuid!(SecureRandom.uuid_v7) }
    assert_equal ["shopping_list_item_not_found", :not_found], [error.code, error.kind]

    error = assert_raises(ApplicationError) { MenuSlot.find_uuid!("1", not_found: :assignment_not_found) }
    assert_equal "assignment_not_found", error.code
  end
end
