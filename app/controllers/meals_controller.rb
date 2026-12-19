class MealsController < ApplicationController
  ROW_FIELDS = %i[ingredient_id name quantity unit note shopping_category].freeze

  # Active meals by name; `?archived=true` lists archived ones.
  def index
    meals = flag_param(:archived) ? current_household.meals.archived : current_household.meals.active
    render json: { data: meals.with_recipe.by_name.map { |meal| MealSerializer.call(meal) } }
  end

  def show
    render json: { data: MealSerializer.call(find_meal) }
  end

  def create
    save_meal(:created)
  end

  def update
    save_meal(:ok, meal_id: params[:id])
  end

  # Archives the meal: menus keep it, the library and generation leave it out.
  def destroy
    current_household.with_write_lock { current_household.meals.find_uuid!(params[:id]).archive! }
    head :no_content
  end

  private

  def find_meal
    current_household.meals.with_recipe.find_uuid!(params[:id])
  end

  # The fields the request sends; MealForm gives omitted ones their empty value
  # and rejects meal type and weekday entries that are not known codes.
  def meal_params
    permitted = params.permit(:name, :recipe_url, :instructions).to_h
    permitted[:servings] = integer_param(:servings) if params.key?(:servings)
    permitted[:meal_types] = array_param(:meal_types) if params.key?(:meal_types)
    permitted[:preferred_days] = array_param(:preferred_days) if params.key?(:preferred_days)
    permitted[:ingredients] = objects_param(:ingredients, ROW_FIELDS) if params.key?(:ingredients)
    permitted
  end

  def save_meal(status, **resource)
    result = MealSaveService.new.call(household: current_household, attributes: meal_params, **resource)
    render json: { data: MealSerializer.call(result.meal), warnings: result.warnings }, status: status
  end
end
