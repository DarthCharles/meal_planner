require "test_helper"

class SessionServiceTest < ActiveSupport::TestCase
  include HouseholdAccountMembers

  setup { @user = member("auth0|session", joined_at: Time.current).user }

  test "starts no session for an account that ended after the user was loaded" do
    @user.membership.household
    User.where(id: @user.id).update_all(deleted_at: Time.current)

    assert_no_difference "Session.count" do
      assert_nil SessionService.new.start(user: @user)
    end
  end

  test "does not renew a session deleted meanwhile" do
    sessions = SessionService.new
    session = sessions.find(token: sessions.start(user: @user).token)
    Session.where(id: session.id).delete_all

    travel SessionService::RENEWAL_INTERVAL + 1.second
    assert_nil sessions.renew(session: session)
  end
end
