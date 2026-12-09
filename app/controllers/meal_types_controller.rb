class MealTypesController < ApplicationController
  def index
    render json: { data: MealTypeCatalogSerializer.call(MealType.catalog) }
  end
end
