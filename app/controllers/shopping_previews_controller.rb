# What the menu's shopping list would hold now, from live recipe data.
class ShoppingPreviewsController < ApplicationController
  def show
    render json: { data: ShoppingListPreviewSerializer.call(ShoppingListCalculator.new(household: current_household, menu_id: params[:menu_id])) }
  end
end
