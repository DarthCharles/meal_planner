# The household and its ordered members from HouseholdQuery.
class HouseholdSerializer < ApplicationResource
  typelize id: :string, name: :string
  attributes :id, :name
  many :members, resource: HouseholdMemberSerializer
end
