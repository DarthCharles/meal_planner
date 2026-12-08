class MealsController < ApplicationController
  ROW_FIELDS = %i[ingredient_id name quantity unit note shopping_category].freeze

  # Active meals by name; `?archived=true` lists archived ones.
  def index
    meals = flag_param(:archived) ? Meal.archived : Meal.active
    render json: { data: meals.preload(*Meal::RECIPE_DETAILS).by_name.map { |meal| MealSerializer.call(meal) } }, status: :ok
  end

  def show
    render json: { data: MealSerializer.call(find_meal) }, status: :ok
  end

  def create
    save_meal(Meal.new)
  end

  def update
    save_meal(find_meal)
  end

  # Archives the meal: menus keep it, the library and generation leave it out (D5).
  def destroy
    find_meal.archive!
    render json: { data: true }, status: :ok
  end

  private

  def find_meal
    Meal.preload(*Meal::RECIPE_DETAILS).find_uuid!(params[:id])
  end

  # Only the fields the request sends: an omitted field keeps its saved value.
  # MealSaveService rejects meal type and weekday entries that are not known codes.
  def meal_params
    permitted = params.permit(:name, :recipe_url, :instructions).to_h
    permitted[:servings] = integer_param(:servings) if params.key?(:servings)
    permitted[:meal_types] = array_param(:meal_types) if params.key?(:meal_types)
    permitted[:preferred_days] = array_param(:preferred_days) if params.key?(:preferred_days)
    permitted[:ingredients] = objects_param(:ingredients, ROW_FIELDS) if params.key?(:ingredients)
    permitted
  end

  def save_meal(meal)
    MealSaveService.new(meal, meal_params).call
    render json: { data: MealSerializer.call(Meal.preload(*Meal::RECIPE_DETAILS).find(meal.id)) }, status: :ok
  end
end
