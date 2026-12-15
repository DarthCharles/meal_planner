# frozen_string_literal: true

require "test_helper"

class SlotOptionsQueryTest < ActiveSupport::TestCase
  setup do
    @menu = create_menu(Date.new(2026, 11, 16))
    @rice = create_meal("Rice", :breakfast, :lunch)
    @soup = create_meal("Soup", :breakfast, :lunch, preferred_days: [:monday])
    @slot = schedule_meal(@menu, @rice, weekday: :monday, meal_type: :lunch)
  end

  test "replacements are active meals for the slot's type absent from the menu, by name" do
    schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    create_meal("Archived", :lunch).archive!
    create_meal("Oatmeal", :breakfast)
    pasta = create_meal("Pasta", :lunch, preferred_days: [:sunday])
    arancini = create_meal("Árancini", :lunch, preferred_days: [:monday])

    replacements = options.replacements
    assert_equal [arancini, pasta], replacements.map(&:meal)
    assert_equal [false, true], replacements.map(&:outside_preferred_days)
  end

  test "swaps are the slots a swap accepts, Monday first, with both meals' days after the exchange" do
    tuesday = schedule_meal(@menu, @soup, weekday: :tuesday, meal_type: :breakfast)
    schedule_meal(@menu, create_meal("Pancakes", :breakfast), weekday: :wednesday, meal_type: :breakfast)
    schedule_meal(@menu, @rice, weekday: :thursday, meal_type: :breakfast)
    schedule_meal(@menu, create_meal("Toast", :breakfast), weekday: :monday, meal_type: :breakfast)
    @rice.meal_preferred_weekdays.create!(weekday: 1)

    swaps = options.swaps
    assert_equal [tuesday], swaps.map(&:slot)
    # Soup prefers Monday; Rice, now Monday only, would move to Tuesday.
    assert_equal [[false, true]], swaps.map { |swap| [swap.outside_preferred_days, swap.current_meal_outside_preferred_days] }
  end

  test "options list exactly the swaps the edit service accepts" do
    meals = [@soup, create_meal("Stew", :lunch, :dinner), create_meal("Eggs", :breakfast)]
    others = [
      schedule_meal(@menu, meals[0], weekday: :tuesday, meal_type: :breakfast),
      # Stew is also Monday's dinner, so it cannot come to Monday's lunch.
      schedule_meal(@menu, meals[1], weekday: :tuesday, meal_type: :lunch),
      schedule_meal(@menu, meals[2], weekday: :wednesday, meal_type: :breakfast),
      schedule_meal(@menu, meals[1], weekday: :monday, meal_type: :dinner),
      schedule_meal(@menu, @rice, weekday: :friday, meal_type: :lunch)
    ]
    listed = options.swaps.map { |swap| swap.slot.id }

    accepted = others.select do |other|
      MenuSlot.transaction do
        MenuSlotEditService.new.swap(
          household: household,
          menu_id: @menu.id,
          a: { id: @slot.id, expected_meal_id: @slot.meal_id },
          b: { id: other.id, expected_meal_id: other.meal_id }
        )
        raise ActiveRecord::Rollback
      end
      true
    rescue ApplicationError
      false
    end
    assert_equal accepted.map(&:id), listed
    assert_equal [others[0].id], listed
  end

  test "an unknown slot or menu is not found" do
    error = assert_raises(ApplicationError) { options(slot_id: SecureRandom.uuid_v7) }
    assert_equal "slot_not_found", error.code
    error = assert_raises(ApplicationError) { SlotOptionsQuery.new.call(household: household, menu_id: SecureRandom.uuid_v7, slot_id: @slot.id) }
    assert_equal "menu_not_found", error.code
  end

  private

  def options(slot_id: @slot.id) = SlotOptionsQuery.new.call(household: household, menu_id: @menu.id, slot_id: slot_id)
end
