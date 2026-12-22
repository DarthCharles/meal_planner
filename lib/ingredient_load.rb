# frozen_string_literal: true

require "csv"

# Adds or updates the listed ingredients from a food list, matched by code, so
# ids and the recipes that point to them stay. Additions and household data are
# never touched. Writes everything or nothing.
class IngredientLoad
  Error = Class.new(StandardError)
  Result = Data.define(:added, :updated, :unchanged)

  COLUMNS = %w[code es en synonyms_es synonyms_en shopping_category grams_per_cup grams_per_piece kcal_per_100g].freeze

  def initialize(path:)
    @path = path
  end

  def call
    rows = read_rows
    Ingredient.transaction do
      existing = Ingredient.listed.lock("FOR NO KEY UPDATE").index_by(&:code)
      reject_removed(existing.keys - rows.map { |row| row["code"] })
      ingredients = rows.map { |row| assign(existing[row["code"]] || Ingredient.new(code: row["code"]), row) }
      reject_invalid(ingredients)

      added, kept = ingredients.partition(&:new_record?)
      updated = kept.select(&:changed?)
      release_names(updated)
      (updated + added).each(&:save!)
      Result.new(added: added.size, updated: updated.size, unchanged: kept.size - updated.size)
    end
  end

  private

  def read_rows
    table = CSV.read(@path, headers: true, encoding: "bom|utf-8")
    missing = COLUMNS - table.headers
    raise Error, "#{@path} lacks the columns #{missing.join(", ")}" if missing.any?

    table.map(&:to_h)
  rescue CSV::MalformedCSVError, Errno::ENOENT => error
    raise Error, "Could not read #{@path}: #{error.message}"
  end

  # A recipe may point to any code ever loaded.
  def reject_removed(codes)
    raise Error, "#{@path} lacks codes already loaded: #{codes.sort.join(", ")}" if codes.any?
  end

  def assign(ingredient, row)
    ingredient.assign_attributes(
      name_es: row["es"], name_en: row["en"],
      synonyms_es: synonyms(row["synonyms_es"]), synonyms_en: synonyms(row["synonyms_en"]),
      shopping_category: row["shopping_category"], grams_per_cup: row["grams_per_cup"].presence,
      grams_per_piece: row["grams_per_piece"].presence, kcal_per_100g: row["kcal_per_100g"].presence
    )
    ingredient
  end

  def synonyms(text) = text.to_s.split(";").map { |name| IngredientName.clean(name) }.reject(&:empty?)

  def reject_invalid(ingredients)
    problems = ingredients.reject(&:valid?).map { |ingredient| "#{ingredient.code}: #{ingredient.errors.full_messages.join(", ")}" }
    %i[code normalized_name_es normalized_name_en].each do |attribute|
      repeated = ingredients.map(&attribute).tally.select { |_value, count| count > 1 }.keys
      problems << "repeated #{attribute}: #{repeated.join(", ")}" if repeated.any?
    end
    raise Error, "#{@path} is invalid:\n#{problems.join("\n")}" if problems.any?
  end

  # Gives each name about to change a placeholder no food can have, so foods may
  # trade names despite the unique indexes, which are checked row by row.
  def release_names(ingredients)
    %w[normalized_name_es normalized_name_en].each do |column|
      renamed = ingredients.select { |ingredient| ingredient.will_save_change_to_attribute?(column) }
      Ingredient.where(id: renamed.map(&:id)).update_all("#{column} = chr(1) || code")
    end
  end
end
