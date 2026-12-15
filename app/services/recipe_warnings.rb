# frozen_string_literal: true

# Likely mistakes in a valid recipe, returned with a saved meal for the client
# to word. Reads MealForm rows before they are written, so a new ingredient is
# compared with the catalog as it was. Each warning is `{code, ...details}`
# with rows as array indexes.
class RecipeWarnings
  def initialize(household:, rows:)
    @household = household
    @rows = rows
  end

  def call
    return [{ code: "no_ingredients" }] if @rows.empty?

    duplicate_ingredients + unlikely_amounts + similar_ingredients + unconvertible_rows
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

  # A new ingredient whose name starts with a catalog name as whole words, or
  # the reverse: Cebolla / Cebolla morada.
  def similar_ingredients
    @rows.select(&:creates_ingredient).filter_map do |row|
      ids = similar_ids(row.normalized_name)
      { code: "similar_ingredient_created", row: row.index, ingredient_ids: ids } if ids.any?
    end
  end

  def similar_ids(normalized_name)
    words = normalized_name.split(" ")
    shorter = (1...words.size).map { |count| words.first(count).join(" ") }
    longer = "#{Ingredient.sanitize_sql_like(normalized_name)} %"
    ingredients = @household.ingredients
    ingredients.where(normalized_name: shorter).or(ingredients.where("normalized_name LIKE ? ESCAPE '\\'", longer))
      .by_name.pluck(:id)
  end

  # Rows a shopping list cannot count in the ingredient's buying unit until an
  # equivalence or package size is set. Ingredients left off lists are skipped.
  def unconvertible_rows
    @rows.reject { |row| row.ingredient.omit_from_shopping_list }.filter_map do |row|
      result = IngredientMeasure.new(row.ingredient).convert(row.quantity, row.unit)
      { code: "cannot_convert", row: row.index } if result.is_a?(IngredientMeasure::Missing)
    end
  end
end
