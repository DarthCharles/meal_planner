class UnitsController < ApplicationController
  def index
    render json: { data: UnitCatalogSerializer.call(Unit.catalog) }
  end
end
