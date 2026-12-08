class MenusController < ApplicationController
  before_action :find_menu, only: %i[update shopping_list]

  # Plans the week after today, replanning its menu in place when it has one.
  def generate
    service = MenuGenerationService.new
    week = MenuGenerationService.next_week
    menu_id = Menu.where(week_start: week.start).pick(:id)
    if menu_id
      render json: { data: MenuSerializer.call(service.regenerate(menu_id: menu_id, date: Date.current, **menu_params)) }
    else
      render json: { data: MenuSerializer.call(service.create(week_start: week.start, **menu_params)) }, status: :created
    end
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
    render json: { data: HomeSerializer.call(HomeQuery.new.call(date: date_param!(:date))) }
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
