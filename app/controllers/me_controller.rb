# Returns the signed-in user's profile.
class MeController < ApplicationController
  def show
    render json: { data: MeSerializer.call({ user: current_user }) }
  end
end
