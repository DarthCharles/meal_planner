class SharedShoppingListsController < ApplicationController
  ERROR_STATUSES = {
    shopping_menu_not_found: :not_found,
    shopping_list_not_found: :not_found,
    shopping_item_not_found: :not_found,
    shopping_list_busy: :service_unavailable
  }.freeze

  rescue_from SharedShoppingListService::Error, with: :render_list_error

  def show
    no_store
    render json: { data: service.read(menu_id: menu_id) }
  end

  def create
    list, created = service.start(menu_id: menu_id)
    render json: { data: list }, status: created ? :created : :ok
  end

  def update_item
    checked = request.request_parameters["checked"]
    unless checked == true || checked == false
      code = :invalid_shopping_check
      return render json: { code: code, errors: { checked: [error_message(code)] } }, status: :unprocessable_entity
    end

    item = service.check(menu_id: menu_id, item_id: path_id!(:item_id, :shopping_item_not_found), checked: checked)
    render json: { data: item }
  end

  private

  def service
    SharedShoppingListService.new
  end

  def menu_id
    path_id!(:menu_id, :shopping_menu_not_found)
  end

  def path_id!(key, error_code)
    id = request.path_parameters.fetch(key)
    raise SharedShoppingListService::Error.new(error_code) unless id.match?(/\A[1-9][0-9]*\z/)

    id
  end

  def render_list_error(error)
    render json: { code: error.code, errors: error_message(error.code) }, status: ERROR_STATUSES.fetch(error.code)
  end

  def error_message(code)
    I18n.t("api.shared_shopping_lists.#{code}", locale: request_locale)
  end
end
