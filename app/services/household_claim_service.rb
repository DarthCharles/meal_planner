# Assigns the first owner to the household created from existing data.
class HouseholdClaimService
  class Error < StandardError; end

  Result = Data.define(:membership, :claimed)

  def call(issuer:, subject:)
    Membership.transaction do
      user = User.find_by(issuer: issuer, subject: subject)
      raise Error, "No user matches ISSUER and SUBJECT" unless user

      membership = user.membership
      households = Household.where.missing(:memberships).limit(2).to_a
      if households.empty? && membership&.owner?
        next Result.new(membership: membership, claimed: false)
      end
      raise Error, "User already belongs to a household" if membership
      raise Error, "No memberless household is available to claim" if households.empty?
      raise Error, "Several memberless households exist. Exactly one is required to claim." if households.size > 1

      household = households.sole

      membership = household.memberships.create!(user: user, role: "owner", joined_at: Time.current)
      Result.new(membership: membership, claimed: true)
    end
  rescue ActiveRecord::RecordNotUnique
    raise Error, "The household or user was claimed by another operation"
  end
end
