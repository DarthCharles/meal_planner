# frozen_string_literal: true

# Likely mistakes in a valid recipe, returned with a saved meal for the client
# to word. Reads MealForm rows. Each warning is `{code, ...details}` with rows
# as array indexes.
class RecipeWarnings
  def initialize(rows:)
    @rows = rows
  end

  def call
    return [{ code: "no_ingredients" }] if @rows.empty?

    duplicate_ingredients + unlikely_amounts
  end

  private

  # Rows of one ingredient that neither unit nor note tells apart.
  def duplicate_ingredients
    @rows.group_by { |row| [row.ingredient, row.unit, row.note] }.values.select { |rows| rows.size > 1 }
      .map { |rows| { code: "duplicate_ingredient", rows: rows.map(&:index) } }
  end

  # Outside the unit's likely range, as 0.5 g of onion.
  def unlikely_amounts
    @rows.reject { |row| Unit.fetch(row.unit).likely?(row.quantity) }
      .map { |row| { code: "unlikely_amount", row: row.index } }
  end
end
