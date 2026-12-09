# frozen_string_literal: true

require "test_helper"
require Rails.root.join("lib/database_backup").to_s

# VACUUM INTO cannot run inside a transaction, so these tests run without the
# test transaction and back up a small database of their own in a temporary
# directory; they write nothing to the test database.
class DatabaseBackupTest < ActiveSupport::TestCase
  self.use_transactional_tests = false

  class SourceRecord < ActiveRecord::Base
    self.abstract_class = true
  end

  setup do
    @directory = Dir.mktmpdir("database-backup")
    SourceRecord.establish_connection(adapter: "sqlite3", database: File.join(@directory, "source.sqlite3"))
    @source = SourceRecord.connection
    @source.execute("CREATE TABLE meals (id text PRIMARY KEY, name text)")
    @source.execute("INSERT INTO meals VALUES ('1', 'Tuna salad')")
  end

  def after_teardown
    super
    SourceRecord.remove_connection
    FileUtils.remove_entry(@directory)
  end

  test "copies the database under its own file name and leaves the source alone" do
    path = backup.call
    assert_equal File.join(@directory, "copy", "source.sqlite3"), path
    SQLite3::Database.new(path, readonly: true) do |copy|
      assert_equal [["1", "Tuna salad"]], copy.execute("SELECT id, name FROM meals")
    end
    assert_equal 1, @source.select_value("SELECT count(*) FROM meals")
  end

  test "refuses to replace an existing copy" do
    backup.call
    @source.execute("DELETE FROM meals")
    error = assert_raises(DatabaseBackup::Error) { backup.call }
    assert_match "already exists", error.message
    SQLite3::Database.new(backup.path, readonly: true) do |copy|
      assert_equal 1, copy.get_first_value("SELECT count(*) FROM meals")
    end
  end

  private

  def backup = DatabaseBackup.new(directory: File.join(@directory, "copy"), connection: @source)
end
