# Checks and unchecks one item of the menu's shared shopping list.
class ShoppingListItemsController < ApplicationController
  def update
    checked = boolean_param!(:checked)
    check = ShoppingListService.new.check(menu_id: params[:menu_id], item_id: params[:id], checked: checked)
    render json: { data: { item: ShoppingListSerializer.item(check.item), version: check.version } }
  end
end
