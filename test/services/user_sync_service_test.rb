require "test_helper"

# Covers profile updates when the verified token's email collides with a local user.
class UserSyncServiceTest < ActiveSupport::TestCase
  include HouseholdAccountMembers

  test "keeps the stored email and syncs the other fields when the claim email is taken" do
    user = member("auth0|requester", email: "previous@example.test").user
    other = member("auth0|other", email: "taken@example.test").user
    identity = AuthenticationService::Identity.new(issuer: user.issuer, subject: user.subject,
      email: " TAKEN@EXAMPLE.TEST ", name: "New Name", email_verified: true)
    messages = []

    Rails.logger.stub(:warn, ->(message) { messages << message }) do
      2.times do
        result = UserSyncService.new.call(identity: identity)
        assert_equal user.id, result.id
        assert_equal "previous@example.test", result.email
      end
    end

    assert_equal "previous@example.test", user.reload.email
    assert_equal "New Name", user.name
    assert user.email_verified?
    assert_equal "taken@example.test", other.reload.email
    assert_equal ["Profile email sync skipped for user #{user.id}"] * 2, messages
  end
end
