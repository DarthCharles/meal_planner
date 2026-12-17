# Loads a household's visible members in display order for the household response.
class HouseholdQuery
  Result = Data.define(:id, :name, :members)

  def call(household:)
    Result.new(id: household.id, name: household.name, members: household.memberships.with_member_details.to_a)
  end
end
