# Lets household owners invite and remove members and issue new password links.
class HouseholdMembersController < ApplicationController
  def create
    invitation = HouseholdAccountService.new.invite(household: current_household,
      actor_id: current_membership.id, email: params[:email], name: params[:name])
    render json: { data: HouseholdInvitationSerializer.call(invitation) }, status: :created
  end

  def set_password_link
    link = HouseholdAccountService.new.set_password_link(household: current_household,
      actor_id: current_membership.id, id: params[:id])
    render json: { data: PasswordLinkSerializer.call(link) }
  end

  def destroy
    HouseholdAccountService.new.remove(household: current_household, actor_id: current_membership.id, id: params[:id])
    head :no_content
  end
end
