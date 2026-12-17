# A membership with its user preloaded by Membership.with_member_details.
class HouseholdMemberSerializer < ApplicationResource
  typelize id: :string, role: CodeTypes::MEMBERSHIP_ROLE
  attributes :id, :role

  typelize :string, nullable: true
  attribute(:name) { |member| member.user.name }
  typelize :string, nullable: true
  attribute(:email) { |member| member.user.email }
  typelize status: CodeTypes::MEMBERSHIP_STATUS
  attribute(:status) { |member| member.status }
  typelize :string, nullable: true
  attribute(:joined_at) { |member| member.joined_at&.iso8601 }
end
