# frozen_string_literal: true

require "fileutils"

# Writes a consistent copy of an SQLite database with VACUUM INTO, which
# works while the server is running, and checks the copy's integrity. It
# never replaces an existing file.
class DatabaseBackup
  Error = Class.new(StandardError)

  attr_reader :path

  # The copy keeps the database's file name, inside `directory`.
  def initialize(directory:, connection: ActiveRecord::Base.connection)
    @connection = connection
    @path = File.join(directory.to_s, File.basename(connection.pool.db_config.database))
  end

  def call
    raise Error, "#{path} already exists; pass another DIR" if File.exist?(path)

    FileUtils.mkdir_p(File.dirname(path))
    @connection.execute("VACUUM INTO #{@connection.quote(path)}")
    verify
    path
  end

  private

  def verify
    SQLite3::Database.new(path, readonly: true) do |copy|
      result = copy.get_first_value("PRAGMA integrity_check")
      raise Error, "#{path} failed its integrity check: #{result}" unless result == "ok"
    end
  end
end
