# Exchanges the meals of two slots of a saved menu.
class SwapsController < ApplicationController
  FIELDS = %w[slot_id expected_meal_id].freeze

  def create
    a, b = %i[a b].map { |key| object_param!(key, FIELDS) }
    menu = MenuSlotEditService.new.swap(household: current_household, menu_id: params[:menu_id], a: slot_ref(a), b: slot_ref(b))
    render json: { data: MenuSerializer.call(menu) }
  end

  private

  def slot_ref(entry) = { id: entry["slot_id"], expected_meal_id: entry["expected_meal_id"] }
end
