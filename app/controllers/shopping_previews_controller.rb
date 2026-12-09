# What the menu's shopping list would hold now, from live recipe data.
class ShoppingPreviewsController < ApplicationController
  def show
    menu = Menu.find_uuid!(params[:menu_id])
    render json: { data: ShoppingListPreviewSerializer.call(ShoppingListCalculator.new(menu)) }
  end
end
