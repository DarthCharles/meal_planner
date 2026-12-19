require "test_helper"

# Exercises ticket row locks on different sessions.
class RealtimeTicketConcurrencyTest < ActiveSupport::TestCase
  include HouseholdAccountMembers
  include PostgreSQLConcurrency

  self.use_transactional_tests = false

  setup do
    @membership = member("concurrent-ticket", role: "owner", joined_at: Time.current)
    @service = RealtimeTicketService.new
    @issued = @service.issue(membership_id: @membership.id)
    @row = RealtimeTicket.find_by!(membership: @membership)
  end

  teardown do
    stop_database_workers
    purge_test_household(@household)
  end

  test "only one of two simultaneous consumers wins" do
    worker = nil
    RealtimeTicket.transaction do
      RealtimeTicket.lock.find(@row.id)
      assert_equal @membership.id, @service.consume(ticket: @issued.ticket)
      worker, pid = on_separate_connection { @service.consume(ticket: @issued.ticket) }
      assert_waiting_for_lock(worker, pid, "FOR UPDATE")
    end

    assert_nil worker_result(worker)
    assert_not RealtimeTicket.exists?(@row.id)
  end

  test "waiting for a ticket lock does not extend the ticket lifetime" do
    worker = nil
    RealtimeTicket.transaction do
      RealtimeTicket.lock.find(@row.id)
      worker, pid = on_separate_connection { @service.consume(ticket: @issued.ticket) }
      assert_waiting_for_lock(worker, pid, "FOR UPDATE")
      travel_to(@issued.expires_at + 1.second)
    end

    assert_nil worker_result(worker)
    assert RealtimeTicket.exists?(@row.id)
  end
end
