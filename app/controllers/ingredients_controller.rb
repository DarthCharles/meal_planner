class IngredientsController < ApplicationController
  FIELDS = [:name, :shopping_category, *Ingredient::BUYING_FIELDS].freeze

  def index
    render json: { data: Ingredient.includes(:meals).by_name.map(&:catalog_json) }
  end

  def create
    save_ingredient(Ingredient.new, :created)
  end

  def update
    save_ingredient(Ingredient.find_uuid!(params[:id]), :ok)
  end

  # A recipe row in any meal, archived or not, keeps its ingredient.
  def destroy
    ingredient = Ingredient.find_uuid!(params[:id])
    meal_ids = ingredient.meal_ingredients.distinct.order(:meal_id).pluck(:meal_id)
    raise ApplicationError.conflict(:ingredient_in_use, meal_ids: meal_ids) if meal_ids.any?

    ingredient.destroy!
    render json: { data: true }, status: :ok
  end

  private

  def save_ingredient(ingredient, status)
    ingredient.update!(params.permit(*FIELDS))
    render json: { data: ingredient.catalog_json }, status: status
  end
end
