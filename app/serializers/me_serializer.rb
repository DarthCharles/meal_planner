# The signed-in user's profile and household context.
class MeSerializer < ApplicationResource
  one :user, resource: UserSerializer
  one :household, resource: HouseholdSummarySerializer, source: proc { self[:membership] }
end
