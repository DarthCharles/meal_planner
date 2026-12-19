require "test_helper"

class MenuTest < ActiveSupport::TestCase
  test "a menu holds one Monday week and a people count from 1 to 100" do
    menu = create_menu(Date.new(2026, 11, 30))
    assert_equal Date.new(2026, 12, 6), menu.week.end_date

    tuesday = household.menus.build(week_start: Date.new(2026, 12, 1), people_count: 1)
    assert_not tuesday.valid?
    assert tuesday.errors.added?(:week_start, :not_monday)
    [0, 101, 1.5, "2people", nil].each do |invalid|
      assert_not household.menus.build(week_start: Date.new(2026, 12, 7), people_count: invalid).valid?, invalid.inspect
    end
    assert_raises(ActiveRecord::RecordNotUnique) do
      Menu.transaction(requires_new: true) do
        household.menus.build(week_start: menu.week_start, people_count: 1).save!(validate: false)
      end
    end
    invalid_weekday = assert_raises(ActiveRecord::StatementInvalid) do
      household.menus.build(week_start: Date.new(2026, 12, 8), people_count: 1).save!(validate: false)
    end
    assert_instance_of PG::CheckViolation, invalid_weekday.cause
  end

  test "slots keep one meal per type and day and one day per meal" do
    menu = create_menu
    tacos = create_meal("Tacos", :lunch, :dinner)
    soup = create_meal("Soup", :dinner)
    schedule_meal(menu, tacos, weekday: :monday, meal_type: :lunch)
    assert_raises(ActiveRecord::RecordNotUnique) do
      MenuSlot.transaction(requires_new: true) { schedule_meal(menu, soup, weekday: :monday, meal_type: :lunch) }
    end
    assert_raises(ActiveRecord::RecordNotUnique) do
      MenuSlot.transaction(requires_new: true) { schedule_meal(menu, tacos, weekday: :monday, meal_type: :dinner) }
    end
    assert_raises(ActiveRecord::RecordInvalid) { schedule_meal(menu, soup, weekday: :funday) }
  end

  test "slots compute their date, preference, and type flags on read" do
    menu = create_menu(Date.new(2026, 11, 30))
    pizza = create_meal("Pizza", :dinner, preferred_days: %i[friday])
    slot = schedule_meal(menu, pizza, weekday: :monday, meal_type: :lunch)
    assert_equal Date.new(2026, 11, 30), slot.date
    assert slot.outside_preferred_days?
    assert slot.meal_type_mismatch?

    pizza.meal_preferred_weekdays.create!(weekday: 1)
    pizza.meal_meal_types.create!(meal_type: "lunch")
    slot = MenuSlot.find(slot.id)
    assert_not slot.outside_preferred_days?
    assert_not slot.meal_type_mismatch?
  end

  test "deleting a menu cascades to its slots and shopping list" do
    menu = create_menu
    schedule_meal(menu, create_meal("Tacos", :dinner), weekday: :monday)
    list = ShoppingList.create!(menu: menu, people_count: 1)
    menu.destroy!
    assert_empty MenuSlot.where(menu_id: menu.id)
    assert_not ShoppingList.exists?(list.id)
  end
end
