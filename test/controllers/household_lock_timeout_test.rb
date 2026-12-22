require "test_helper"

# Exercises the HTTP error with a real lock conflict on two PostgreSQL sessions.
class HouseholdLockTimeoutTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include PostgreSQLConcurrency

  self.use_transactional_tests = false

  teardown do
    stop_database_workers
    purge_test_household(@household)
  end

  test "a household write that times out returns database_busy" do
    get "/api/me"
    assert_response :ok
    locked = Queue.new
    release = Queue.new
    household_id = household.id
    worker, = on_separate_connection do
      Household.transaction do
        Household.lock("FOR NO KEY UPDATE").find(household_id)
        locked << true
        raise "The request did not release the lock" unless release.pop(timeout: TIMEOUT)
      end
    end
    assert locked.pop(timeout: TIMEOUT)

    connection = database_connection
    previous_timeout = connection.select_value("SHOW lock_timeout")
    connection.execute("SET lock_timeout = '100ms'")
    patch "/api/settings", params: { default_people_count: 2 }, as: :json
    assert_response :service_unavailable
    assert_equal "database_busy", JSON.parse(response.body).dig("error", "code")
    assert_equal 1, household.setting.reload.default_people_count
  ensure
    connection&.execute("SET lock_timeout = #{connection.quote(previous_timeout)}") if previous_timeout
    release&.push(true)
    worker_result(worker) if worker
  end
end
