class MenusController < ApplicationController
  before_action :find_menu, only: %i[update shopping_list]

  def generate
    menu = MenuGenerationService.new.call(week: MenuGenerationService.next_week, **menu_params)
    render json: { data: menu }, status: :created
  end

  def update
    @menu.update!(menu_params)
    render json: { data: Menu.with_recipe_details.find(@menu.id) }
  end

  def shopping_list
    render json: { data: ShoppingListCalculator.new(@menu).preview_json }
  end

  def update_meal_assignments
    menu = MenuMealAssignmentService.new.call(menu_id: params[:id], assignments: assignment_payload)
    render json: { data: menu }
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
    render json: { data: menu }
  end

  def index
    render json: { data: Menu.newest_first.with_recipe_details }
  end

  def home
    render json: { data: MenuHomeQuery.new.call(date: home_date) }
  end

  def summaries
    render json: { data: Menu.newest_first.map(&:summary_json) }
  end

  def show
    render json: { data: find_menu(Menu.with_recipe_details) }, status: :ok
  end

  private

  def assignment_payload
    assignments = params[:assignments]
    return assignments unless assignments.is_a?(Array)

    assignments.map { |entry| entry.is_a?(ActionController::Parameters) ? entry.to_unsafe_h : entry }
  end

  def home_date
    date = params[:date]
    raise ApplicationError.invalid_field(:date, :invalid) unless date.is_a?(String) && date.match?(/\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z/)

    Date.iso8601(date)
  rescue Date::Error
    raise ApplicationError.invalid_field(:date, :invalid)
  end

  def find_menu(scope = Menu)
    @menu = (scope.find_by(id: params[:id]) if ApplicationRecord.uuid?(params[:id])) ||
      raise(ApplicationError.not_found(:menu_not_found))
  end

  def menu_params
    return {} unless params.key?(:people_count)

    value = params[:people_count]
    { people_count: value.is_a?(Integer) || value.is_a?(String) ? value : nil }
  end
end
