require "test_helper"

# Exercises the user indexes on separate PostgreSQL connections.
class UserSyncConcurrencyTest < ActiveSupport::TestCase
  include HouseholdAccountMembers
  include PostgreSQLConcurrency

  self.use_transactional_tests = false

  setup do
    @identity = AuthenticationService::Identity.new(issuer: AuthenticatedRequests::ISSUER,
      subject: "auth0|concurrent-sign-in", email: "concurrent-sign-in@example.test", email_verified: false, name: "Cook")
  end

  teardown do
    stop_database_workers
    provisioned_household = User.find_by(issuer: @identity.issuer, subject: @identity.subject)&.membership&.household
    [provisioned_household, @household].compact.uniq.each { |record| purge_test_household(record) }
  end

  test "two callbacks for the same new login share one household and both get a session" do
    first = nil
    duplicate = @identity.with(email: @identity.email.upcase)
    assert_difference ["User.count", "Household.count", "HouseholdSetting.count", "Membership.count"], 1 do
      second, session = behind_user_insert(-> { first = sync(@identity) }) do
        user = sync(duplicate)
        [user, SessionService.new.start(user: user)]
      end
      assert_equal first.id, second.id
      assert session
    end
    assert SessionService.new.start(user: first)
    assert_equal 2, Session.where(user: first).count
    assert_equal "owner", first.membership.role
  end

  test "concurrent callbacks with different logins cannot claim the same email" do
    other = @identity.with(subject: "auth0|other-sign-in", email: @identity.email.upcase)
    assert_difference ["User.count", "Household.count", "HouseholdSetting.count", "Membership.count"], 1 do
      result = behind_user_insert(-> { sync(@identity) }) do
        sync(other)
      rescue UserSyncService::EmailInUse
        :email_in_use
      end
      assert_equal :email_in_use, result
    end
  end

  test "a callback that loses to an invitation for the same login joins the existing household" do
    home = household
    invited = nil
    assert_no_difference ["Household.count", "HouseholdSetting.count"] do
      user = behind_user_insert(-> { invited = member(@identity.subject, email: @identity.email) }) do
        sync(@identity)
      end
      assert_equal invited.user_id, user.id
      assert_equal [home.id, "member"], [user.membership.household_id, user.membership.role]
      assert invited.reload.joined_at
    end
  end

  test "an invitation that loses to a callback for its login does not delete that login" do
    owner = member("auth0|concurrent-invitation-owner", role: "owner", joined_at: Time.current)
    management = Minitest::Mock.new
    management.expect(:create_login, @identity.subject, email: @identity.email, name: @identity.name)
    link = Auth0ManagementClient::PasswordLink.new(set_password_url: "https://example.test/ticket", expires_at: 1.day.from_now)
    management.expect(:create_password_link, link, subject: @identity.subject)

    result = Rails.application.config.x.stub(:auth0, -> { AuthenticatedRequests::SETTINGS }) do
      behind_user_insert(-> { sync(@identity) }) do
        HouseholdAccountService.new(management: management).invite(household: Household.find(owner.household_id),
          actor_id: owner.id, email: @identity.email, name: @identity.name)
      rescue ApplicationError => error
        error.code
      end
    end

    assert_equal "email_taken", result
    assert_mock management
    assert_equal [owner.id], household.memberships.ids
    assert_equal "owner", User.find_by!(issuer: @identity.issuer, subject: @identity.subject).membership.role
  end

  private

  def sync(identity) = UserSyncService.new.call(identity: identity)

  def behind_user_insert(first, &second)
    worker = nil
    User.transaction do
      first.call
      worker, pid = on_separate_connection(&second)
      assert_waiting_for_lock(worker, pid, 'INSERT INTO "users"')
    end
    worker_result(worker)
  end
end
