# Home for the client's local `date`.
class HomeController < ApplicationController
  def show
    render json: { data: HomeSerializer.call(HomeQuery.new.call(household: current_household, date: date_param!(:date))) }
  end
end
