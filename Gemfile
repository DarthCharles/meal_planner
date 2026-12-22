source "https://rubygems.org"

ruby "3.4.12"

gem "rails", "~> 8.1.4"
gem "pg", "~> 1.6"
gem "puma", "~> 7.0"
# Action Cable adapter backed by PostgreSQL, in development and production.
gem "solid_cable", "~> 3.0.12"
# Reduces boot times through caching; required in config/boot.rb
gem "bootsnap", ">= 1.4.2", require: false
# Cross-origin requests from the client.
gem "rack-cors"
gem "jwt", "~> 3.1"
# JSON serializers in app/serializers.
gem "alba", "~> 4.0"
# Generates the client's response types from app/serializers.
gem "typelizer", "~> 0.15"
# The food list is built from and loaded out of CSV files.
gem "csv"

group :development, :test do
  gem "pry-rails"
end

group :development do
  gem "listen", "~> 3.2"
end

# Windows does not include zoneinfo files, so bundle the tzinfo-data gem
gem "tzinfo-data", platforms: %i[windows jruby]
