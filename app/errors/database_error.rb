# Identifies lock contention that prevented a PostgreSQL statement from completing.
module DatabaseError
  def self.busy?(error)
    error.is_a?(ActiveRecord::LockWaitTimeout) || error.is_a?(ActiveRecord::Deadlocked)
  end
end
