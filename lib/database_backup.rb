# frozen_string_literal: true

require "fileutils"
require "open3"
require "tempfile"

# Dumps the primary PostgreSQL database to a verified archive and publishes it
# without replacing an existing copy.
class DatabaseBackup
  Error = Class.new(StandardError)

  attr_reader :path

  def initialize(directory:, connection: ActiveRecord::Base.connection)
    @connection = connection
    @path = File.join(directory.to_s, "#{File.basename(connection.pool.db_config.database)}.dump")
  end

  def call
    raise Error, "#{path} already exists; pass another DIR" if File.exist?(path)

    directory = File.dirname(path)
    FileUtils.mkdir_p(directory)
    Tempfile.create(["database-backup-", ".dump"], directory) do |archive|
      run_tool(connection_environment, "pg_dump", "--no-password", "--format=custom", "--file", archive.path)
      run_tool({}, "pg_restore", "--list", archive.path)
      File.link(archive.path, path)
    end
    path
  rescue Errno::EEXIST
    raise Error, "#{path} already exists; pass another DIR"
  rescue SystemCallError => error
    raise Error, "Could not write backup to #{path} (#{error.class})"
  end

  private

  def connection_environment
    settings = @connection.pool.db_config.configuration_hash.dup
    settings[:user] = settings[:username] if settings[:username]
    settings[:dbname] = settings[:database] if settings[:database]

    PG::Connection.conndefaults.each_with_object({}) do |option, environment|
      variable = option[:envvar]
      value = settings[option[:keyword].to_sym]
      environment[variable] = value.to_s if variable && !value.nil?
    end
  end

  def run_tool(environment, tool, *arguments)
    _out, stderr, status = Open3.capture3(environment, tool, *arguments)
    unless status.success?
      message = "#{tool} failed (#{status})"
      detail = stderr.strip
      raise Error, detail.empty? ? message : "#{message}: #{detail}"
    end
  rescue Errno::ENOENT
    raise Error, "#{tool} is required; install the PostgreSQL client tools and add them to PATH"
  end
end
