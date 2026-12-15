class IngredientsController < ApplicationController
  FIELDS = [:name, :shopping_category, *(Ingredient::BUYING_FIELDS - [:omit_from_shopping_list])].freeze

  def index
    render json: { data: current_household.ingredients.with_meals.by_name.map { |ingredient| IngredientSerializer.call(ingredient) } }
  end

  def show
    render json: { data: IngredientSerializer.call(current_household.ingredients.with_meals.find_uuid!(params[:id])) }
  end

  def create
    save_ingredient(current_household.ingredients.new, :created)
  end

  def update
    save_ingredient(current_household.ingredients.find_uuid!(params[:id]), :ok)
  end

  # A recipe row in any meal, archived or not, keeps its ingredient.
  def destroy
    ingredient = current_household.ingredients.find_uuid!(params[:id])
    meal_ids = ingredient.meal_ingredients.distinct.order(:meal_id).pluck(:meal_id)
    raise ApplicationError.conflict(:ingredient_in_use, meal_ids: meal_ids) if meal_ids.any?

    ingredient.destroy!
    head :no_content
  end

  # Merges this ingredient into `into_id` and returns the target.
  def merge
    result = IngredientMergeService.new.call(household: current_household, id: params[:id], into_id: string_param!(:into_id))
    render json: { data: IngredientSerializer.call(result.ingredient), warnings: result.warnings }
  end

  private

  # Fields left out keep their values. Rails would cast any string to a
  # boolean, so the flag is read as a JSON boolean only.
  def ingredient_params
    attributes = params.permit(*FIELDS).to_h
    attributes[:omit_from_shopping_list] = boolean_param(:omit_from_shopping_list) if params.key?(:omit_from_shopping_list)
    attributes
  end

  def save_ingredient(ingredient, status)
    ingredient.update!(ingredient_params)
    saved = current_household.ingredients.with_meals.find(ingredient.id)
    render json: { data: IngredientSerializer.call(saved) }, status: status
  rescue ActiveRecord::RecordNotUnique
    raise unless ingredient.name_conflict?

    raise ApplicationError.from_errors(ingredient.errors)
  end
end
