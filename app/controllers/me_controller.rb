# Returns the signed-in user's profile and household.
class MeController < ApplicationController
  def show
    render json: { data: MeSerializer.call({ user: current_user, membership: current_membership }) }
  end
end
