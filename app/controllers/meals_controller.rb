class MealsController < ApplicationController
  ROW_FIELDS = %i[ingredient_id name quantity unit note shopping_category].freeze

  # Active meals by name; `?archived=true` lists archived ones.
  def index
    meals = params[:archived] == "true" ? Meal.archived : Meal.active
    render json: { data: meals.preload(*Meal::RECIPE_DETAILS).by_name }, status: :ok
  end

  def show
    meal = find_meal
    if meal
      render json: { data: meal }, status: :ok
    else
      render json: { errors: I18n.t("api.meal_not_found", id: params[:id]) }, status: :not_found
    end
  end

  def create
    save_meal(Meal.new)
  end

  def update
    meal = find_meal
    return render json: { errors: I18n.t("api.meal_not_found", id: params[:id]) }, status: :not_found unless meal

    save_meal(meal)
  end

  # Archives the meal: menus keep it, the library and generation leave it out (D5).
  def destroy
    meal = find_meal
    return render json: { errors: I18n.t("api.meal_not_found", id: params[:id]) }, status: :not_found unless meal

    meal.archive!
    render json: { data: true }, status: :ok
  end

  private

  def find_meal
    Meal.preload(*Meal::RECIPE_DETAILS).find_by(id: params[:id]) if ApplicationRecord.uuid?(params[:id])
  end

  def meal_params
    permitted = params.permit(:name, :recipe_url, :instructions, :servings).to_h
    if params.key?(:servings)
      value = params[:servings]
      permitted[:servings] = value.is_a?(Integer) || value.is_a?(String) ? value : nil
    end
    %i[meal_types preferred_days].each do |key|
      next unless params.key?(key)

      values = params[key]
      permitted[key] = values.is_a?(Array) && values.all? { |value| value.is_a?(String) } ? values : nil
    end
    if params.key?(:ingredients)
      rows = params[:ingredients]
      permitted[:ingredients] = if rows.is_a?(Array) && rows.all? { |row| row.is_a?(ActionController::Parameters) }
        rows.map { |row| ROW_FIELDS.each_with_object({}) { |key, values| values[key] = row[key] if row.key?(key) } }
      end
    end
    permitted
  end

  def save_meal(meal)
    MealSaveService.new(meal, meal_params).call
    render json: { data: Meal.preload(*Meal::RECIPE_DETAILS).find(meal.id) }, status: :ok
  rescue ActiveRecord::RecordInvalid
    render json: { errors: meal.errors }, status: :unprocessable_content
  end
end
