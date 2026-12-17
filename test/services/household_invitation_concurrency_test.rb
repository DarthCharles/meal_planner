require "test_helper"

# Uses separate SQLite connections to invite the same email from two threads.
class HouseholdInvitationConcurrencyTest < ActiveSupport::TestCase
  include ManagementRequests

  self.use_transactional_tests = false

  teardown do
    if @owner
      users = household.memberships.pluck(:user_id)
      Membership.where(household_id: household.id).delete_all
      User.where(id: users).delete_all
      household.setting.destroy!
      household.destroy!
    end
  end

  test "both concurrent invitations reach Auth0 and its conflict leaves one member" do
    issuer = AuthenticatedRequests::ISSUER
    owner = User.create!(issuer: issuer, subject: "auth0|concurrency-owner")
    @owner = household.memberships.create!(user: owner, role: "owner", joined_at: Time.current)
    subject = "auth0|concurrent-invitation"
    expect_management_token
    expect_management "POST", "/api/v2/users", Net::HTTPCreated, { user_id: subject }
    expect_management "POST", "/api/v2/users", Net::HTTPConflict
    expect_password_link subject

    client = Auth0ManagementClient.send(:new)
    http = Object.new
    receive = method(:get_management_response)
    login_requests = Queue.new
    respond = Queue.new
    http.define_singleton_method(:request) do |request|
      response = receive.call(request)
      if request.path == "/api/v2/users"
        login_requests << JSON.parse(request.body).fetch("email")
        raise "The second invitation did not reach Auth0" unless respond.pop(timeout: 5)
      end
      response
    end
    start = ->(*, **, &block) { block.call(http) }

    results = Rails.application.config.x.stub(:auth0, -> { AuthenticatedRequests::SETTINGS }) do
      Net::HTTP.stub(:start, start) do
        threads = ["same@example.test", " SAME@EXAMPLE.TEST "].map do |email|
          Thread.new do
            ActiveRecord::Base.connection_pool.with_connection do
              service = HouseholdAccountService.new(management: client)
              service.invite(household: household, actor_id: @owner.id, email: email, name: "Guest").member.id
            end
          rescue ApplicationError => error
            error.code
          end
        end
        emails = threads.size.times.map { login_requests.pop(timeout: 5) }
        threads.size.times { respond << true }
        outcomes = threads.map(&:value)
        assert_equal ["same@example.test", "same@example.test"], emails
        outcomes
      end
    end

    members = household.memberships.where(role: "member")
    assert_equal 1, members.count
    assert_equal [members.sole.id, "email_taken"].sort, results.sort
    assert_equal "same@example.test", members.sole.user.email
    assert_empty management_requests
  end
end
