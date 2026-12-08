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

    item = service.check(menu_id: menu_id, item_id: path_id!(:item_id, :shopping_list_item_not_found), checked: checked)
    render json: { data: item }
  end

  private

  def service
    SharedShoppingListService.new
  end

  def menu_id
    path_id!(:menu_id, :menu_not_found)
  end

  def path_id!(key, error_code)
    id = request.path_parameters.fetch(key)
    raise ApplicationError.not_found(error_code) unless ApplicationRecord.uuid?(id)

    id
  end
end
