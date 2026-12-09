class ShoppingCategoriesController < ApplicationController
  def index
    render json: { data: ShoppingCategoryCatalogSerializer.call(ShoppingCategory.catalog) }
  end
end
