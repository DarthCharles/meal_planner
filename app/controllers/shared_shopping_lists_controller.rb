class SharedShoppingListsController < ApplicationController
  def show
    no_store
    list = service.read(menu_id: menu_id)
    render json: { data: list && ShoppingListSerializer.call(list) }
  end

  def create
    list, created = service.start(menu_id: menu_id)
    render json: { data: ShoppingListSerializer.call(list) }, status: created ? :created : :ok
  end

  def update_item
    checked = boolean_param!(:checked)
    item = service.check(menu_id: menu_id, item_id: request.path_parameters.fetch(:item_id), checked: checked)
    render json: { data: ShoppingListSerializer.item(item) }
  end

  private

  def service
    SharedShoppingListService.new
  end

  # Path values only: a `menu_id` in the query or body cannot redirect the request.
  def menu_id
    request.path_parameters.fetch(:menu_id)
  end
end
