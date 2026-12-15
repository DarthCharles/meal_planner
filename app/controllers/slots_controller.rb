# One slot of a saved menu: its options and replacing its meal.
class SlotsController < ApplicationController
  def options
    options = SlotOptionsQuery.new.call(household: current_household, menu_id: params[:menu_id], slot_id: params[:id])
    render json: { data: SlotOptionsSerializer.call(options) }
  end

  # Replaces the slot's meal with one not in the menu.
  def update
    menu = MenuSlotEditService.new.replace(
      household: current_household,
      menu_id: params[:menu_id],
      slot_id: params[:id],
      expected_meal_id: params[:expected_meal_id],
      meal_id: params[:meal_id]
    )
    render json: { data: MenuSerializer.call(menu) }
  end
end
