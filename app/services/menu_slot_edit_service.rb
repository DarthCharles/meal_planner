# frozen_string_literal: true

# Changes which meal fills a slot of a saved menu, under MenuSlotRules. Each
# edit runs in one IMMEDIATE transaction: the slots are found, then checked
# against the meal the client last saw in them, then against the rules, and
# nothing is written until every check passes. Returns the menu preloaded for
# rendering and broadcasts `menu_changed` after commit.
class MenuSlotEditService
  # Exchanges the meals of slots `a` and `b`, each `{id:, expected_meal_id:}`.
  def swap(household:, menu_id:, a:, b:)
    edit(household: household, menu_id: menu_id) do |rules|
      first, second = [a, b].map { |ref| rules.slot!(ref[:id]) }
      check_fresh!(first, a[:expected_meal_id])
      check_fresh!(second, b[:expected_meal_id])
      error = rules.swap_error(first, second)
      raise error if error

      first_meal, second_meal = first.meal, second.meal
      write(first, second_meal)
      write(second, first_meal)
    end
  end

  # Puts an unused meal into the slot; the slot keeps its id and type.
  def replace(household:, menu_id:, slot_id:, expected_meal_id:, meal_id:)
    edit(household: household, menu_id: menu_id) do |rules|
      slot = rules.slot!(slot_id)
      check_fresh!(slot, expected_meal_id)
      meal = household.meals.with_tags.find_uuid(meal_id)
      error = rules.replacement_error(slot, meal)
      raise error if error

      write(slot, meal)
    end
  end

  private

  def edit(household:, menu_id:)
    # The SQLite adapter starts this transaction in immediate mode before reading the slots.
    menu = Menu.transaction do |transaction|
      menu = household.menus.find_uuid!(menu_id)
      yield MenuSlotRules.for(menu: menu)
      transaction.after_commit { ShoppingListChannel.broadcast_menu_changed(menu.id) }
      menu
    end
    household.menus.with_recipe_details.find(menu.id)
  end

  def check_fresh!(slot, expected_meal_id)
    return if slot.meal_id == expected_meal_id

    raise ApplicationError.conflict(:stale_slot, slot_id: slot.id, meal_id: slot.meal_id)
  end

  # A unique key the rules did not foresee means the slots changed under us.
  def write(slot, meal)
    slot.update!(meal: meal)
  rescue ActiveRecord::RecordNotUnique
    raise ApplicationError.conflict(:stale_slot, slot_id: slot.id, meal_id: slot.meal_id_was)
  end
end
