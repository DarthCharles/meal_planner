# Returns the signed-in user's profile.
class MeController < ApplicationController
  skip_before_action :require_household!, only: :show

  def show
    render json: { data: MeSerializer.call({ user: current_user, membership: current_membership }) }
  end
end
