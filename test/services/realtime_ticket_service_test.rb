require "test_helper"

# Exercises the account check in the ticket issuance transaction.
class RealtimeTicketServiceTest < ActiveSupport::TestCase
  include HouseholdAccountMembers

  test "issuing rejects a membership removed after it passed the account gate" do
    membership = member("ticket-requester", role: "owner", joined_at: Time.current)
    assert Membership.active_account.exists?(membership.id)
    membership.destroy!

    assert_no_difference "RealtimeTicket.count" do
      error = assert_raises(ApplicationError) do
        RealtimeTicketService.new.issue(membership_id: membership.id)
      end
      assert_equal "unauthenticated", error.code
      assert_equal :unauthorized, error.status
    end
  end
end
