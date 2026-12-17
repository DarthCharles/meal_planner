# Returns the signed-in user's profile and lets them delete their account.
class MeController < ApplicationController
  def show
    render json: { data: MeSerializer.call({ user: current_user, membership: current_membership }) }
  end

  def destroy
    HouseholdAccountService.new.leave(household: current_household, actor_id: current_membership.id)
    head :no_content
  end
end
