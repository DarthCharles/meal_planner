# Reads the current household and lets its owner rename it.
class HouseholdsController < ApplicationController
  def show
    household = HouseholdQuery.new.call(household: current_household)
    render json: { data: HouseholdSerializer.call(household) }
  end

  def update
    household = HouseholdAccountService.new.rename(household: current_household,
      actor_id: current_membership.id, name: string_param(:name))
    render json: { data: HouseholdSerializer.call(household) }
  end
end
