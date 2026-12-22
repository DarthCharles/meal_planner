# frozen_string_literal: true

namespace :ingredients do
  desc "Add or update the listed ingredients from db/foods.csv"
  task load: :environment do
    require Rails.root.join("lib/ingredient_load").to_s

    result = IngredientLoad.new(path: Rails.root.join("db/foods.csv")).call
    puts "Listed ingredients: #{result.added} added, #{result.updated} updated, #{result.unchanged} unchanged"
  rescue IngredientLoad::Error => error
    abort error.message
  end
end
