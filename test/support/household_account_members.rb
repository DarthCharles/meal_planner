# Builds membership states for household account tests.
module HouseholdAccountMembers
  def member(subject, household: self.household, role: "member", joined_at: nil, created_at: Time.current, email: nil)
    user = User.create!(issuer: AuthenticatedRequests::ISSUER, subject: subject, email: email, name: "Guest Cook")
    household.memberships.create!(user: user, role: role, joined_at: joined_at, created_at: created_at)
  end

  def headers_for(member)
    namespace = AuthenticatedRequests::NAMESPACE
    auth_headers({ "sub" => member.user.subject,
      "#{namespace}/name" => member.user.name, "#{namespace}/email" => member.user.email,
      "#{namespace}/email_verified" => member.user.email_verified })
  end
end
