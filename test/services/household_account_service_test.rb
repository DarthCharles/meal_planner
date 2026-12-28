require "test_helper"

# Exercises account rules and Auth0 call order through the service's public methods.
class HouseholdAccountServiceTest < ActiveSupport::TestCase
  include ManagementRequests
  include HouseholdAccountMembers
  include ActionCable::TestHelper

  OWNER_SUBJECT = "auth0|owner"
  GUEST_SUBJECT = "auth0|guest"
  EMAIL = "guest@example.test"

  setup do
    @owner = member(OWNER_SUBJECT, role: "owner", joined_at: Time.current)
    @client = Auth0ManagementClient.send(:new)
    @service = HouseholdAccountService.new(management: @client)
  end

  teardown do
    assert_empty management_requests
  end

  test "normalizes an invitation and creates the login and ticket before either Comal record" do
    freeze_time do
      expect_management_token
      expect_login
      expect_password_link(GUEST_SUBJECT) do
        assert_not User.exists?(subject: GUEST_SUBJECT)
        assert_equal 1, household.memberships.count
      end
      result = nil
      assert_difference({ "User.count" => 1, "Membership.count" => 1 }) do
        result = invite(email: "  GUEST@EXAMPLE.TEST  ", name: " Guest Cook ")
      end
      user = result.member.user
      assert_equal EMAIL, user.email
      assert_equal "Guest Cook", user.name
      assert_equal AuthenticatedRequests::ISSUER, user.issuer
      assert_equal GUEST_SUBJECT, user.subject
      assert result.member.invited?
      assert_equal TICKET_URL, result.set_password_url
      assert_equal Time.current + 24.hours, result.expires_at
    end
  end

  test "validates every field and rejects an email domain without a dot before Auth0" do
    error = assert_application_error("validation_failed") { invite(email: "a@b", name: " ") }
    assert_equal({ "email" => [{ code: "invalid" }], "name" => [{ code: "blank" }] }, error.fields)
    error = assert_application_error("validation_failed") { invite(email: nil, name: nil) }
    assert_equal({ "email" => [{ code: "blank" }], "name" => [{ code: "blank" }] }, error.fields)
  end

  test "an existing Comal email is taken even when the account is soft-deleted" do
    existing = member("different-subject", email: EMAIL)
    assert_no_difference ["User.count", "Membership.count"] do
      assert_application_error("email_taken") { invite }
      existing.user.update!(deleted_at: Time.current)
      existing.update!(deleted_at: Time.current)
      assert_application_error("email_taken") { invite }
    end
  end

  test "an Auth0 email conflict leaves Comal unchanged" do
    expect_management_token
    expect_login status: Net::HTTPConflict
    assert_no_difference ["User.count", "Membership.count"] do
      assert_application_error("email_taken") { invite }
    end
  end

  test "a failed transaction rolls back both records and deletes the Auth0 login" do
    expect_management_token
    expect_login
    expect_password_link GUEST_SUBJECT
    expect_delete_login GUEST_SUBJECT
    transaction = Household.method(:transaction)
    failure = lambda do |**options, &write|
      transaction.call(**options) do |transaction|
        write.call(transaction)
        raise ActiveRecord::RecordInvalid.new(User.new)
      end
    end
    assert_no_difference ["User.count", "Membership.count"] do
      Household.stub(:transaction, failure) do
        assert_raises(ActiveRecord::RecordInvalid) { invite }
      end
    end
  end

  test "a unique email race cleans up the Auth0 login and returns email_taken" do
    expect_management_token
    expect_login
    expect_password_link(GUEST_SUBJECT) { member("racing-subject", email: EMAIL) }
    expect_delete_login GUEST_SUBJECT
    assert_application_error("email_taken") { invite }
    assert_equal "racing-subject", User.find_by!(email: EMAIL).subject
    assert_not User.exists?(subject: GUEST_SUBJECT)
  end

  test "an invitation timeout preserves a login that already provisioned a household" do
    home = create_household(name: "Guest's household")
    expect_management_token
    expect_login
    expect_password_link(GUEST_SUBJECT) do
      member(GUEST_SUBJECT, household: home, role: "owner", joined_at: Time.current, email: EMAIL)
    end

    timeout = ActiveRecord::LockWaitTimeout.new
    Household.stub(:transaction, ->(**) { raise timeout }) do
      assert_same timeout, assert_raises(ActiveRecord::LockWaitTimeout) { invite }
    end
    assert_equal [@owner.id], household.memberships.ids
    assert_equal home.id, User.find_by!(issuer: AuthenticatedRequests::ISSUER, subject: GUEST_SUBJECT).membership.household_id
  end

  test "failed invitation cleanup logs the subject and the dashboard action" do
    expect_management_token
    expect_login
    expect_password_link GUEST_SUBJECT, status: Net::HTTPBadGateway
    expect_delete_login GUEST_SUBJECT, status: Net::HTTPServiceUnavailable
    messages = []
    Rails.logger.stub(:error, ->(message) { messages << message }) do
      assert_application_error("account_service_unavailable") { invite }
    end
    assert_equal ["Auth0 cleanup failed: delete login #{GUEST_SUBJECT} in the dashboard"], messages
    assert_not User.exists?(subject: GUEST_SUBJECT)
  end

  test "login creation timeouts and server errors leave Comal unchanged" do
    expect_management_token
    [Net::ReadTimeout, Net::HTTPBadGateway].each do |status|
      expect_login status: status
      assert_no_difference ["User.count", "Membership.count"] do
        assert_application_error("account_service_unavailable") { invite }
      end
    end
  end

  test "a Management API 401 fails the request and the next request fetches a token" do
    expect_management_token
    expect_login status: Net::HTTPUnauthorized
    assert_no_difference ["User.count", "Membership.count"] do
      assert_application_error("account_service_unavailable") { invite }
    end

    expect_management_token
    expect_login
    expect_password_link GUEST_SUBJECT
    assert invite.member.persisted?
  end

  test "a rate-limited ticket rolls back the login and can be retried" do
    expect_management_token
    expect_login
    expect_password_link GUEST_SUBJECT, status: Net::HTTPTooManyRequests
    expect_delete_login GUEST_SUBJECT
    assert_no_difference ["User.count", "Membership.count"] do
      assert_application_error("account_service_unavailable") { invite }
    end

    expect_login
    expect_password_link GUEST_SUBJECT
    assert invite.member.persisted?
  end

  test "removal keeps Comal unchanged on an Auth0 failure and resumes if the login is already deleted" do
    guest = member(GUEST_SUBJECT, joined_at: 1.minute.ago)
    expect_management_token
    expect_delete_login GUEST_SUBJECT, status: Net::HTTPServiceUnavailable
    assert_no_difference ["User.count", "Membership.count"] do
      assert_application_error("account_service_unavailable") { remove(guest) }
    end

    expect_delete_login(GUEST_SUBJECT) { assert Membership.exists?(guest.id) }
    failure = ->(*) { raise ActiveRecord::StatementTimeout }
    Household.stub(:transaction, failure) do
      assert_raises(ActiveRecord::StatementTimeout) { remove(guest) }
    end
    assert Membership.exists?(guest.id)
    assert User.exists?(guest.user_id)

    expect_delete_login GUEST_SUBJECT, status: Net::HTTPNotFound
    assert_difference({ "User.count" => -1, "Membership.count" => -1 }) { remove(guest) }
  end

  test "owner departure promotes the earliest joined active member" do
    late = member("late", joined_at: 2.days.ago)
    early = member("early", joined_at: 3.days.ago)
    invited = member("invited", created_at: 5.days.ago)
    member("deleted", joined_at: 5.days.ago).user.update!(deleted_at: Time.current)
    expect_management_token
    expect_delete_login OWNER_SUBJECT

    assert_disconnect(@owner) { leave }

    assert_not User.exists?(@owner.user_id)
    assert early.reload.owner?
    assert_equal "member", late.reload.role
    assert invited.reload.invited?
    assert_nil household.reload.deleted_at
  end

  test "a non-owner leaves while the owner has no join date" do
    @owner.update!(joined_at: nil)
    guest = member(GUEST_SUBJECT, joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login GUEST_SUBJECT

    assert_disconnect(guest) { leave(guest) }

    assert_not User.exists?(guest.user_id)
    assert_nil household.reload.deleted_at
    assert_nil @owner.reload.deleted_at
    assert_nil @owner.user.reload.deleted_at
    assert @owner.owner?
  end

  test "owner departure soft-deletes the household if its last successor leaves during the Auth0 delete" do
    successor = member("successor", joined_at: 1.day.ago)
    invited = member("invited")
    expect_management_token
    expect_delete_login(OWNER_SUBJECT) { delete_member(successor) }

    assert_disconnect(@owner) { leave }

    assert_soft_deleted
    assert_nil invited.reload.deleted_at
    assert_nil invited.user.reload.deleted_at
    assert_nil User.with_active_account.find_by(id: invited.user_id)
  end

  test "owner departure promotes the next successor if the earliest leaves during the Auth0 delete" do
    earliest = member("earliest", joined_at: 2.days.ago)
    remaining = member("remaining", joined_at: 1.day.ago)
    expect_management_token
    expect_delete_login(OWNER_SUBJECT) { delete_member(earliest) }

    leave

    assert remaining.reload.owner?
    assert_nil household.reload.deleted_at
    assert_not User.exists?(@owner.user_id)
  end

  test "last account deletion resumes after a rate limit and hides the household once the owner is blocked" do
    first = member("first", created_at: 2.days.ago)
    second = member("second", created_at: 1.day.ago)
    expect_management_token
    expect_delete_login first.user.subject
    expect_delete_login second.user.subject, status: Net::HTTPTooManyRequests
    assert_application_error("account_service_unavailable") { leave }
    assert_not Membership.exists?(first.id)
    assert_not User.exists?(first.user_id)
    assert Membership.exists?(second.id)
    assert_nil household.reload.deleted_at
    assert_nil @owner.reload.deleted_at
    assert_nil @owner.user.reload.deleted_at

    session = SessionService.new.start(user: @owner.user)
    expect_delete_login second.user.subject
    expect_block_login OWNER_SUBJECT, true
    assert_disconnect(@owner) { leave }

    assert_not User.exists?(second.user_id)
    assert_soft_deleted
    assert_nil User.with_active_account.find_by(id: @owner.user_id)

    # Restoring the account does not bring the session back.
    [household, @owner, @owner.user].each { |record| record.reload.update!(deleted_at: nil) }
    assert_nil SessionService.new.find(token: session.token)
  end

  test "removal sends no disconnect if its enclosing transaction rolls back" do
    guest = member(GUEST_SUBJECT)
    expect_management_token
    expect_delete_login GUEST_SUBJECT
    stream = "action_cable/#{guest.id}"

    assert_no_broadcasts(stream) do
      Membership.transaction do
        remove(guest)
        assert_not Membership.exists?(guest.id)
        assert_no_broadcasts(stream)
        raise ActiveRecord::Rollback
      end
    end

    assert Membership.exists?(guest.id)
  end

  test "last-member departure unblocks the owner and promotes an invitee who joins during cleanup" do
    first = member("first", created_at: 2.days.ago)
    joining = member("joining", created_at: 1.day.ago)
    expect_management_token
    expect_delete_login(first.user.subject) { joining.update!(joined_at: Time.current) }
    expect_block_login OWNER_SUBJECT, true
    expect_block_login OWNER_SUBJECT, false
    expect_delete_login OWNER_SUBJECT

    leave

    assert joining.reload.owner?
    assert_nil household.reload.deleted_at
    assert_not User.exists?(@owner.user_id)
    assert_not User.exists?(first.user_id)
  end

  test "last account deletion unblocks the owner if the soft delete fails" do
    expect_management_token
    expect_block_login OWNER_SUBJECT, true
    expect_block_login OWNER_SUBJECT, false
    failure = ->(*) { raise ActiveRecord::StatementTimeout }
    Household.stub(:transaction, failure) do
      assert_raises(ActiveRecord::StatementTimeout) { leave }
    end
    assert_nil household.reload.deleted_at
    assert_nil @owner.reload.deleted_at
    assert_nil @owner.user.reload.deleted_at
  end

  test "unblocking an Auth0 login that is already gone still raises LoginNotFound" do
    expect_management_token
    expect_block_login OWNER_SUBJECT, false, status: Net::HTTPNotFound

    with_management do
      assert_raises(Auth0ManagementClient::LoginNotFound) do
        @client.set_blocked(subject: OWNER_SUBJECT, blocked: false)
      end
    end
  end

  test "failed unblock cleanup logs the subject and the dashboard action" do
    expect_management_token
    expect_block_login OWNER_SUBJECT, true
    expect_block_login OWNER_SUBJECT, false, status: Net::HTTPServiceUnavailable
    messages = []
    failure = ->(*) { raise ActiveRecord::StatementTimeout }
    Rails.logger.stub(:error, ->(message) { messages << message }) do
      Household.stub(:transaction, failure) do
        assert_raises(ActiveRecord::StatementTimeout) { leave }
      end
    end
    assert_equal ["Auth0 cleanup failed: unblock login #{OWNER_SUBJECT} in the dashboard"], messages
  end

  private

  def assert_disconnect(membership, &block)
    messages = capture_broadcasts("action_cable/#{membership.id}", &block)
    assert_equal [{ "type" => "disconnect", "reconnect" => false }], messages
  end

  def invite(email: EMAIL, name: "Guest Cook")
    with_management { @service.invite(household: household, actor_id: @owner.id, email: email, name: name) }
  end

  def remove(guest)
    with_management { @service.remove(household: household, actor_id: @owner.id, id: guest.id) }
  end

  def leave(member = @owner)
    with_management { @service.leave(household: household, actor_id: member.id) }
  end

  def with_management(&work)
    http = Object.new
    receive = method(:get_management_response)
    http.define_singleton_method(:request) { |request| receive.call(request) }
    start = ->(*, **, &block) { block.call(http) }
    Rails.application.config.x.stub(:auth0, -> { AuthenticatedRequests::SETTINGS }) do
      Net::HTTP.stub(:start, start, &work)
    end
  end

  def expect_login(status: Net::HTTPCreated)
    expect_management "POST", "/api/v2/users", status, { user_id: GUEST_SUBJECT } do |body|
      assert_equal EMAIL, body.fetch("email")
      assert_equal "Guest Cook", body.fetch("name")
      assert_equal "Username-Password-Authentication", body.fetch("connection")
      assert_equal false, body.fetch("verify_email")
      assert_operator body.fetch("password").size, :>=, 24
    end
  end

  def delete_member(member)
    Membership.transaction do
      member.destroy!
      member.user.destroy!
    end
  end

  def assert_application_error(code, &block)
    assert_raises(ApplicationError, &block).tap { |error| assert_equal code, error.code }
  end

  def assert_soft_deleted
    deleted_at = household.reload.deleted_at
    assert deleted_at
    assert_equal deleted_at, @owner.reload.deleted_at
    assert_equal deleted_at, @owner.user.reload.deleted_at
  end
end
