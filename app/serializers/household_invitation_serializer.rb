# A new membership, with its password ticket in the same response.
class HouseholdInvitationSerializer < PasswordLinkSerializer
  one :member, resource: HouseholdMemberSerializer
end
