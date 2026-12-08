class SharedShoppingListsController < ApplicationController
  def show
    no_store
    render json: { data: service.read(menu_id: menu_id) }
  end

  def create
    list, created = service.start(menu_id: menu_id)
    render json: { data: list }, status: created ? :created : :ok
  end

  def update_item
    checked = params[:checked]
    raise ApplicationError.invalid_field(:checked, :inclusion) unless checked == true || checked == false

    item = service.check(menu_id: menu_id, item_id: request.path_parameters.fetch(:item_id), checked: checked)
    render json: { data: item }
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
