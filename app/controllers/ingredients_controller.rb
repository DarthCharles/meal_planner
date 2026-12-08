class IngredientsController < ApplicationController
  FIELDS = [:name, :shopping_category, *Ingredient::BUYING_FIELDS].freeze

  def index
    render json: { data: Ingredient.includes(:meals).by_name.map(&:catalog_json) }
  end

  def create
    save_ingredient(Ingredient.new, :created)
  end

  def update
    ingredient = find_ingredient
    return render_not_found unless ingredient

    save_ingredient(ingredient, :ok)
  end

  def destroy
    ingredient = find_ingredient
    return render_not_found unless ingredient

    ingredient.destroy!
    render json: { data: true }, status: :ok
  rescue ActiveRecord::DeleteRestrictionError, ActiveRecord::InvalidForeignKey
    render json: { errors: I18n.t("api.ingredient_in_use") }, status: :unprocessable_content
  end

  private

  def find_ingredient
    Ingredient.find_by(id: params[:id]) if ApplicationRecord.uuid?(params[:id])
  end

  def render_not_found
    render json: { errors: I18n.t("api.ingredient_not_found") }, status: :not_found
  end

  def save_ingredient(ingredient, status)
    if ingredient.update(params.permit(*FIELDS))
      render json: { data: ingredient.catalog_json }, status: status
    else
      render json: { errors: ingredient.errors }, status: :unprocessable_content
    end
  end
end
