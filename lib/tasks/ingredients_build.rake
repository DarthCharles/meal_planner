# frozen_string_literal: true

require_relative "../ingredient_list_build"

namespace :ingredients do
  desc "Build db/foods.csv from db/foods_source.csv and the USDA files (USDA_DIR=path, default tmp/usda)"
  task build: :environment do
    build = IngredientListBuild.new(
      source: Rails.root.join("db/foods_source.csv"),
      usda: ENV.fetch("USDA_DIR") { Rails.root.join("tmp/usda") },
      output: Rails.root.join("db/foods.csv")
    )
    puts build.call
  rescue IngredientListBuild::Error => error
    abort error.message
  end
end
