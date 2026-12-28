require "test_helper"
require "active_record/testing/query_assertions"

# Covers joining, and profile updates when the verified token's email collides with a local user.
class UserSyncServiceTest < ActiveSupport::TestCase
  include HouseholdAccountMembers
  include ActiveRecord::Assertions::QueryAssertions

  test "the first sign-in records the join date and an unchanged one writes nothing" do
    guest = member("auth0|guest", email: "guest@example.test")
    identity = AuthenticationService::Identity.new(issuer: guest.user.issuer, subject: guest.user.subject,
      email: "guest@example.test", name: "Guest Cook", email_verified: false)

    freeze_time do
      UserSyncService.new.call(identity: identity)
      assert_equal Time.current, guest.reload.joined_at
    end
    assert_queries_count(1) { UserSyncService.new.call(identity: identity) }
  end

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

  test "an unresolved provisioning collision discards the database cause" do
    identity = AuthenticationService::Identity.new(issuer: AuthenticatedRequests::ISSUER,
      subject: "auth0|new", email: "private@example.test", name: "Cook", email_verified: true)
    conflict = ->(**) { raise ActiveRecord::RecordNotUnique, "Key (email)=(private@example.test) already exists" }

    Household.stub(:create!, conflict) do
      error = assert_raises(UserSyncService::Failed) { UserSyncService.new.call(identity: identity) }
      assert_nil error.cause
      assert_equal "an account provisioning conflict could not be resolved", error.message
    end
  end
end
