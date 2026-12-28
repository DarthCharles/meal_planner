# frozen_string_literal: true

require "yaml"

# The bilingual starter recipes in file order. Food codes resolve to shared
# ingredient records, so a copy uses the same IDs as a recipe written by hand.
module Cookbook
  LOCALES = %w[es en].freeze
  RECIPES = YAML.safe_load_file(Rails.root.join("db/cookbook.yml"), symbolize_names: true, freeze: true)
  BY_CODE = RECIPES.index_by { |recipe| recipe.fetch(:code) }.freeze

  def self.ingredients_by_code(recipes)
    codes = recipes.flat_map { |recipe| recipe.fetch(:ingredients).map { |row| row.fetch(:food) } }.uniq
    Ingredient.listed.where(code: codes).index_by(&:code)
  end

  # Both the preview and the saved recipe use these exact scaled quantities.
  def self.scale(recipe, servings:)
    multiplier = Rational(servings, recipe.fetch(:servings))
    rows = recipe.fetch(:ingredients).map do |row|
      quantity = Quantity.parse(row.fetch(:quantity))
      quantity = scaled_quantity(quantity, row.fetch(:unit), multiplier) unless multiplier == 1
      row.merge(quantity: quantity)
    end
    recipe.merge(servings: servings, ingredients: rows)
  end

  def self.meal_attributes(recipe, locale:, ingredients:, servings:)
    recipe = scale(recipe, servings: servings)
    {
      name: recipe.fetch(:"name_#{locale}"),
      instructions: recipe.fetch(:"instructions_#{locale}"),
      servings: recipe.fetch(:servings),
      meal_types: recipe.fetch(:meal_types),
      ingredients: recipe.fetch(:ingredients).map do |row|
        { ingredient_id: ingredients.fetch(row.fetch(:food)).id, quantity: Quantity.format(row.fetch(:quantity)),
          unit: row.fetch(:unit), note: row[:"note_#{locale}"] }
      end
    }
  end

  def self.scaled_quantity(quantity, unit, multiplier)
    amount = quantity * multiplier
    return amount.ceil if unit == "piece" && quantity.denominator == 1

    step = case unit
    when "g", "ml" then amount < 50 ? 5 : 10
    else Rational(1, 4)
    end
    [(amount / step).round, 1].max * step
  end
  private_class_method :scaled_quantity
end
