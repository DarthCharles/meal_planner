class SharedShoppingListsController < ApplicationController
  def show
    no_store
    result = service.read(menu_id: menu_id)
    render json: { data: result && ShoppingListSerializer.call(result) }
  end

  def create
    result, created = service.start(menu_id: menu_id)
    render json: { data: ShoppingListSerializer.call(result) }, status: created ? :created : :ok
  end

  def update_item
    checked = boolean_param!(:checked)
    check = service.check(menu_id: menu_id, item_id: request.path_parameters.fetch(:item_id), checked: checked)
    render json: { data: { item: ShoppingListSerializer.item(check.item), version: check.version } }
  end

  private

  def service
    ShoppingListService.new
  end

  # Path values only: a `menu_id` in the query or body cannot redirect the request.
  def menu_id
    request.path_parameters.fetch(:menu_id)
  end
end
