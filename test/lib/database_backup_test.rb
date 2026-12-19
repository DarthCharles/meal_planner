# frozen_string_literal: true

require "test_helper"
require Rails.root.join("lib/database_backup").to_s

# Exercises the PostgreSQL client tools against the Rails test database.
class DatabaseBackupTest < ActiveSupport::TestCase
  setup do
    @directory = Dir.mktmpdir("database-backup")
  end

  teardown do
    FileUtils.remove_entry(@directory)
  end

  test "writes a custom-format archive of the test database" do
    path = backup.call
    assert_equal File.join(@directory, "copy", "meal_planner_test.dump"), path

    list, status = Open3.capture2("pg_restore", "--list", path)
    assert status.success?
    assert_match(/ DATABASE .*\bmeal_planner_test\b|dbname: meal_planner_test/, list)
    assert_match(/TABLE DATA public meals /, list)
    assert_equal 0o600, File.stat(path).mode & 0o777
  end

  test "refuses to replace an existing copy" do
    FileUtils.mkdir_p(File.dirname(backup.path))
    File.binwrite(backup.path, "earlier copy")

    error = assert_raises(DatabaseBackup::Error) { backup.call }
    assert_match "already exists", error.message
    assert_equal "earlier copy", File.binread(backup.path)
  end

  test "removes the temporary copy if archive verification fails" do
    failure = ->(_environment, tool, *_arguments) do
      status = Struct.new(:success?).new(tool == "pg_dump")
      ["", "pg_restore: error: unsupported archive version\n", status]
    end

    Open3.stub(:capture3, failure) do
      error = assert_raises(DatabaseBackup::Error) { backup.call }
      assert_match "pg_restore failed", error.message
      assert_includes error.message, "pg_restore: error: unsupported archive version"
    end
    assert_empty Dir.children(File.dirname(backup.path))
  end

  test "passes a hosted connection's password and TLS mode outside the arguments" do
    config = ActiveRecord::DatabaseConfigurations::UrlConfig.new("production", "primary",
      "postgresql://cook:s3cret@db.example.test:5433/hosted?sslmode=require", {})
    connection = Struct.new(:pool).new(Struct.new(:db_config).new(config))
    calls = []
    record = ->(environment, *command) do
      calls << [environment, command]
      ["", "", Struct.new(:success?).new(true)]
    end

    Open3.stub(:capture3, record) { DatabaseBackup.new(directory: @directory, connection: connection).call }
    environment, command = calls.first
    assert_equal({ "PGHOST" => "db.example.test", "PGPORT" => "5433", "PGUSER" => "cook", "PGPASSWORD" => "s3cret",
      "PGDATABASE" => "hosted", "PGSSLMODE" => "require" }, environment)
    assert_equal "pg_dump", command.first
    assert_no_match(/s3cret/, calls.flat_map(&:last).join(" "))
  end

  test "names the missing client tool" do
    Open3.stub(:capture3, ->(*) { raise Errno::ENOENT }) do
      assert_match "pg_dump is required", assert_raises(DatabaseBackup::Error) { backup.call }.message
    end
  end

  private

  def backup = DatabaseBackup.new(directory: File.join(@directory, "copy"))
end
