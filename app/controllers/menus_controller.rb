class MenusController < ApplicationController
  before_action :find_menu, only: :update

  # Summaries, newest week first.
  def index
    render json: { data: Menu.newest_first.map { |menu| MenuSerializer.summary(menu) } }
  end

  def show
    render json: { data: MenuSerializer.call(find_menu(Menu.with_recipe_details)) }
  end

  # Plans the week starting `week_start`; `409 menu_exists` when it has a menu.
  def create
    menu = MenuGenerationService.new.create(week_start: date_param!(:week_start), **menu_params)
    render json: { data: MenuSerializer.call(menu) }, status: :created
  end

  def update
    @menu.update!(menu_params)
    render json: { data: MenuSerializer.call(Menu.with_recipe_details.find(@menu.id)) }
  end

  # Replans the menu in place; `date` is the client's local date (D17).
  def regenerate
    menu = MenuGenerationService.new.regenerate(menu_id: params[:id], date: date_param!(:date), **menu_params)
    render json: { data: MenuSerializer.call(menu) }
  end

  private

  def find_menu(scope = Menu)
    @menu = scope.find_uuid!(params[:id])
  end

  def menu_params
    params.key?(:people_count) ? { people_count: integer_param(:people_count) } : {}
  end
end
