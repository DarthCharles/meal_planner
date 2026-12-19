# frozen_string_literal: true

require_relative "../database_backup"

namespace :db do
  desc "Dump the primary PostgreSQL database to db/backups/<today>/ (DIR=path); never replaces a copy"
  task backup: :environment do
    directory = ENV.fetch("DIR") { Rails.root.join("db/backups", Date.current.iso8601).to_s }
    puts "Backup: #{DatabaseBackup.new(directory: directory).call}"
  rescue DatabaseBackup::Error => error
    abort error.message
  end
end
