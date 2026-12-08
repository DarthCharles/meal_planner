# Counts the SELECT statements a block runs, for tests that guard against N+1
# queries: a list endpoint should run as many with one record as with many.
module QueryCounter
  def count_selects
    queries = 0
    subscriber = ->(_name, _started, _finished, _id, payload) do
      queries += 1 if payload[:name] != "SCHEMA" && payload[:sql].match?(/\ASELECT\b/i)
    end
    ActiveSupport::Notifications.subscribed(subscriber, "sql.active_record") { yield }
    queries
  end
end

ActiveSupport.on_load(:action_dispatch_integration_test) { include QueryCounter }
