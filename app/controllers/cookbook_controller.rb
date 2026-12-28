# Serves the bilingual cookbook and copies selections into the signed-in household.
class CookbookController < ApplicationController
  def index
    recipes = CookbookQuery.new.call(household: current_household)
    render json: { data: CookbookRecipeSerializer.call(recipes) }
  end

  def create_copies
    result = CookbookCopyService.new.call(household: current_household, codes: params.fetch(:codes, []), locale: params[:locale])
    render json: { data: CookbookCopiesSerializer.call(result) }, status: :created
  end
end
