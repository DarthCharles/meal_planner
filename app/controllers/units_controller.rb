class UnitsController < ApplicationController
  def index
    render json: { data: Unit.catalog }, status: :ok
  end
end
