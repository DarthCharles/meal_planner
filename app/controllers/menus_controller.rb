class MenusController < ApplicationController
  before_action :find_menu, only: %i[update shopping_list]

  def generate
    menu = MenuGenerationService.new.call(week: MenuGenerationService.next_week, **menu_params)
    render json: { data: MenuSerializer.call(menu) }, status: :created
  end

  def update
    @menu.update!(menu_params)
    render json: { data: MenuSerializer.call(Menu.with_recipe_details.find(@menu.id)) }
  end

  def shopping_list
    render json: { data: ShoppingListSerializer.preview(ShoppingListCalculator.new(@menu)) }
  end

  def update_meal_assignments
    menu = MenuMealAssignmentService.new.call(menu_id: params[:id], assignments: assignment_payload)
    render json: { data: MenuSerializer.call(menu) }
  end

  def replacement_candidates
    candidates = MenuMealAssignmentService.new.replacement_candidates(
      menu_id: params[:id], assignment_id: params[:assignment_id]
    )
    render json: { data: candidates }
  end

  def replace_with_unused_meal
    menu = MenuMealAssignmentService.new.replace_with_unused_meal(
      menu_id: params[:id],
      assignment_id: params[:assignment_id],
      expected_meal_id: params[:expected_meal_id],
      meal_id: params[:meal_id]
    )
    render json: { data: MenuSerializer.call(menu) }
  end

  def index
    render json: { data: Menu.newest_first.with_recipe_details.map { |menu| MenuSerializer.call(menu) } }
  end

  def home
    home = MenuHomeQuery.new.call(date: date_param!(:date))
    render json: { data: home.merge(current_menu: home[:current_menu]&.then { |menu| MenuSerializer.call(menu) }) }
  end

  def summaries
    render json: { data: Menu.newest_first.map { |menu| MenuSerializer.summary(menu) } }
  end

  def show
    render json: { data: MenuSerializer.call(find_menu(Menu.with_recipe_details)) }, status: :ok
  end

  private

  def assignment_payload
    assignments = params[:assignments]
    return assignments unless assignments.is_a?(Array)

    assignments.map { |entry| entry.is_a?(ActionController::Parameters) ? entry.to_unsafe_h : entry }
  end

  def find_menu(scope = Menu)
    @menu = scope.find_uuid!(params[:id])
  end

  def menu_params
    params.key?(:people_count) ? { people_count: integer_param(:people_count) } : {}
  end
end
