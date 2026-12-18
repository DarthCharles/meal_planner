require "test_helper"

# Starts competing consumers on separate connections to the committed ticket.
class RealtimeTicketConcurrencyTest < ActiveSupport::TestCase
  include HouseholdAccountMembers
  self.use_transactional_tests = false

  test "only one of two simultaneous consumers wins" do
    membership = member("concurrent-ticket", role: "owner", joined_at: Time.current)
    ticket = RealtimeTicketService.new.issue(membership_id: membership.id).ticket
    ready = Queue.new
    start = Queue.new
    threads = Array.new(2) do
      Thread.new do
        RealtimeTicket.connection_pool.with_connection do |connection|
          ready << connection.object_id
          start.pop
          RealtimeTicketService.new.consume(ticket: ticket)
        end
      end
    end

    connections = Array.new(2) { ready.pop(timeout: 10) }
    assert connections.all?, "Each consumer must acquire a database connection"
    assert_equal 2, connections.uniq.size
    2.times { start << true }
    assert_equal [membership.id], threads.map(&:value).compact
    assert_not RealtimeTicket.exists?(membership_id: membership.id)
  ensure
    threads&.size&.times { start << true }
    threads&.each { |thread| thread.join if thread.alive? }
    membership&.destroy!
    membership&.user&.destroy!
    @household&.setting&.destroy!
    @household&.destroy!
  end
end
