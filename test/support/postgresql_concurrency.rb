# Coordinates writes on different database sessions and observes PostgreSQL's
# lock waits before letting the blocking transaction commit.
module PostgreSQLConcurrency
  TIMEOUT = 4

  def on_separate_connection
    ready = Queue.new
    worker = Thread.new do
      Thread.current.report_on_exception = false
      ActiveRecord::Base.connection_pool.with_connection do |connection|
        ready << connection.select_value("SELECT pg_backend_pid()")
        yield connection
      end
    end
    (@database_workers ||= []) << worker
    pid = ready.pop(timeout: TIMEOUT)
    assert pid, "The worker must acquire its own PostgreSQL session"
    refute_equal database_connection.select_value("SELECT pg_backend_pid()"), pid
    [worker, pid]
  end

  def assert_waiting_for_lock(worker, pid, lock_clause)
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + TIMEOUT
    while worker.alive? && Process.clock_gettime(Process::CLOCK_MONOTONIC) < deadline
      database_connection.execute("SELECT pg_stat_clear_snapshot()")
      query = database_connection.select_value(<<~SQL)
        SELECT query FROM pg_stat_activity
        WHERE pid = #{Integer(pid)} AND pg_backend_pid() = ANY (pg_blocking_pids(pid))
      SQL
      return if query&.include?(lock_clause)
      Thread.pass
    end
    flunk "Expected another PostgreSQL session to wait on #{lock_clause}"
  end

  def worker_result(worker)
    assert worker.join(TIMEOUT), "The database worker did not finish"
    worker.value
  end

  def stop_database_workers
    @database_workers&.each do |worker|
      next unless worker.alive?

      worker.kill
      worker.join(TIMEOUT)
    end
  end

  def database_connection = ActiveRecord::Base.lease_connection

  def purge_test_household(household)
    return unless household

    user_ids = household.memberships.pluck(:user_id)
    Menu.where(household: household).delete_all
    Meal.where(household: household).delete_all
    Ingredient.where(household: household).delete_all
    Membership.where(household: household).delete_all
    HouseholdSetting.where(household_id: household.id).delete_all
    User.where(id: user_ids).delete_all
    household.destroy!
  end
end
