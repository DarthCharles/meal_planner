class MenusController < ApplicationController
  before_action :find_menu, only: %i[update shopping_list]

  def generate
    week_start = MenuGenerationService.next_monday(from: Time.current.utc)
    menu = MenuGenerationService.new.call(week_start: week_start, **menu_params)
    render json: { data: menu }, status: :created
  rescue MenuGenerationService::InsufficientMealsError => e
    render json: { errors: e.message }, status: :unprocessable_entity
  rescue ActiveRecord::RecordInvalid => e
    render json: { errors: e.record.errors }, status: :unprocessable_entity
  end

  def update
    if @menu.update(menu_params)
      render json: { data: @menu }
    else
      render json: { errors: @menu.errors }, status: :unprocessable_entity
    end
  end

  def shopping_list
    render json: { data: MenuShoppingListService.new.call(menu: @menu) }
  end

  def update_meal_assignments
    menu = MenuMealAssignmentService.new.call(menu_id: params[:id], assignments: assignment_payload)
    render json: { data: menu }
  rescue MenuMealAssignmentService::Error => e
    render_assignment_error(e)
  end

  def replacement_candidates
    candidates = MenuMealAssignmentService.new.replacement_candidates(
      menu_id: params[:id], assignment_id: params[:assignment_id]
    )
    render json: { data: candidates }
  rescue MenuMealAssignmentService::Error => e
    render_assignment_error(e)
  end

  def replace_with_unused_meal
    body = request.request_parameters
    menu = MenuMealAssignmentService.new.replace_with_unused_meal(
      menu_id: params[:id],
      assignment_id: params[:assignment_id],
      expected_meal_id: body["expected_meal_id"],
      meal_id: body["meal_id"]
    )
    render json: { data: menu }
  rescue MenuMealAssignmentService::Error => e
    render_assignment_error(e)
  end

  def index
    render json: { data: Menu.newest_first.with_recipe_details }
  end

  def home
    date = params[:date]
    unless date.is_a?(String) && date.match?(/\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z/)
      return render_invalid_home_date
    end

    render json: { data: MenuHomeQuery.new.call(date: Date.iso8601(date)) }
  rescue Date::Error
    render_invalid_home_date
  end

  def summaries
    menus = Menu.newest_first.pluck(:id, :from, :to)
    render json: { data: menus.map { |id, from, to| { id: id, from: from, to: to } } }
  end

  def show
    @menu = Menu.with_recipe_details.find_by(id: params[:id])

    if @menu.present?
      render json: { data: @menu }, status: :ok
    else
      render json: { errors: I18n.t("api.menu_not_found", id: params[:id]) }, status: 404
    end
  end

  private

  def render_assignment_error(error)
    render json: {
      code: error.code,
      errors: { assignments: [I18n.t("api.meal_assignments.#{error.code}")] }
    }, status: error.status
  end

  def assignment_payload
    # Rails removes null array entries from params, which can turn an invalid batch into a replacement.
    body = JSON.parse(request.raw_post.to_s)
    body["assignments"] if body.is_a?(Hash)
  rescue JSON::ParserError
    nil
  end

  def render_invalid_home_date
    render json: { errors: I18n.t("api.invalid_menu_date") }, status: :unprocessable_entity
  end

  def find_menu
    @menu = Menu.find_by(id: params[:id])
    render json: { errors: I18n.t("api.menu_not_found", id: params[:id]) }, status: :not_found unless @menu
  end

  def menu_params
    return {} unless params.key?(:people_count)

    value = params[:people_count]
    { people_count: value.is_a?(Integer) || value.is_a?(String) ? value : nil }
  end
end
