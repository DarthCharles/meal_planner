class MealTypesController < ApplicationController
  def index
    render json: { data: MealType.catalog }
  end
end
