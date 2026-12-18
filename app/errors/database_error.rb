# Identifies statements that ran out of time waiting for a SQLite lock.
module DatabaseError
  def self.busy?(error)
    error.is_a?(ActiveRecord::StatementTimeout) || error.cause.is_a?(SQLite3::BusyException)
  end
end
