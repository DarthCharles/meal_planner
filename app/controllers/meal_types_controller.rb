class MealTypesController < ApplicationController
  def index
    render json: { data: MealType.catalog }, status: :ok
  end
end
