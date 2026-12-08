# frozen_string_literal: true

require_relative "../recipe_book/export"
require_relative "../recipe_book/review"
require_relative "../recipe_book/import"

namespace :recipes do
  default_directory = -> { ENV.fetch("DIR") { Rails.root.join("db/backups", Date.current.iso8601).to_s } }

  desc "Back up the database and export the recipe book to db/backups/<date>/ (DIR=path, FORCE=1 to replace an export)"
  task export: :environment do
    export = RecipeBook::Export.new(directory: default_directory.call, force: ENV["FORCE"] == "1")
    counts = export.call
    puts "Backup: #{export.backup_path}#{counts["backup_created"] ? "" : " (kept the existing file)"}"
    puts "Export: #{export.export_path}"
    counts["tables"].each { |table, count| puts format("  %-36s %5d", table, count["exported"]) }
    puts "Counts: #{export.counts_path} (verified against the database)"
  rescue RecipeBook::Export::Error => error
    abort error.message
  end

  desc "Write review.md and a draft cleanup.json next to an export (DIR=path)"
  task review: :environment do
    review = RecipeBook::Review.new(directory: default_directory.call)
    created = review.call
    puts "Review: #{review.review_path}"
    puts "Cleanup: #{review.cleanup_path}#{created ? " (draft written)" : " (kept the existing file)"}"
  end

  desc "Load an export into an empty database, applying its cleanup.json (DIR=path)"
  task import: :environment do
    import = RecipeBook::Import.new(directory: default_directory.call)
    counts = import.call
    puts "Imported #{import.export_path} with #{import.cleanup_path}"
    counts.each { |table, count| puts format("  %-26s %5d", table, count) }
    import.warnings.each { |warning| puts "Warning: #{warning}" }
  rescue RecipeBook::Import::Error => error
    abort error.message
  end
end
