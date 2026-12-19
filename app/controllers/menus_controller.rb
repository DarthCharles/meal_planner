class MenusController < ApplicationController
  # Summaries, newest week first.
  def index
    render json: { data: MenuSummarySerializer.call(current_household.menus.newest_first) }
  end

  def show
    render json: { data: MenuSerializer.call(find_menu(current_household.menus.with_recipe_details)) }
  end

  # Plans the week starting `week_start`; `409 menu_exists` when it has a menu.
  def create
    menu = MenuGenerationService.new.create(household: current_household, week_start: date_param!(:week_start), **menu_params)
    render json: { data: MenuSerializer.call(menu) }, status: :created
  end

  def update
    menu = current_household.with_write_lock do
      menu = find_menu(current_household.menus.with_recipe_details)
      menu.update!(menu_params)
      menu
    end
    render json: { data: MenuSerializer.call(menu) }
  end

  # Replans the menu in place; `date` is the client's local date.
  def regenerate
    menu = MenuGenerationService.new.regenerate(household: current_household, menu_id: params[:id], date: date_param!(:date), **menu_params)
    render json: { data: MenuSerializer.call(menu) }
  end

  private

  def find_menu(scope)
    scope.find_uuid!(params[:id])
  end

  def menu_params
    params.key?(:people_count) ? { people_count: integer_param(:people_count) } : {}
  end
end
