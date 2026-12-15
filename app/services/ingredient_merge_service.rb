# frozen_string_literal: true

# Merges a duplicate ingredient into another, in one IMMEDIATE
# transaction. Every recipe row moves to the target. The target keeps its own
# buying fields, takes the source's equivalences only where its own are
# empty, and takes the source's category only when it has none. Shared
# shopping list items move where their list has no item for the target;
# deleting the source leaves the rest as named lines. Rows measured in
# `package` need a target with a package size. Returns the target
# preloaded for rendering, with `cannot_convert` warnings for moved rows that
# the target cannot count in its buying unit.
class IngredientMergeService
  Result = Data.define(:ingredient, :warnings)
  EQUIVALENCES = %i[grams_per_piece grams_per_ml].freeze

  def call(household:, id:, into_id:)
    raise ApplicationError.invalid(:same_ingredient) if id == into_id

    target_id, warnings = Ingredient.transaction do
      source = household.ingredients.find_uuid!(id)
      target = household.ingredients.find_uuid!(into_id)
      require_package_size!(source, target)
      moved_ids = source.meal_ingredients.pluck(:id)
      adopt_fields(target, source)
      MealIngredient.where(id: moved_ids).update_all(ingredient_id: target.id)
      move_list_items(household: household, source: source, target: target)
      source.destroy!
      [target.id, unconvertible(target, moved_ids)]
    end
    Result.new(ingredient: household.ingredients.with_meals.find(target_id), warnings: warnings)
  end

  private

  # A row in `package` counts the ingredient's packages, so a target without a
  # package size would leave it unsavable. Refused before anything is written.
  def require_package_size!(source, target)
    return if target.package_size

    meal_ids = source.meal_ingredients.where(unit: "package").distinct.order(:meal_id).pluck(:meal_id)
    raise ApplicationError.invalid(:package_size_required, meal_ids: meal_ids) if meal_ids.any?
  end

  def adopt_fields(target, source)
    EQUIVALENCES.each { |field| target[field] = source[field] if target[field].nil? }
    target.shopping_category = source.shopping_category if target.shopping_category == "uncategorized"
    target.save!
  end

  def move_list_items(household:, source:, target:)
    lists = ShoppingList.where(menu_id: household.menus.select(:id))
    items = ShoppingListItem.where(shopping_list_id: lists.select(:id))
    lists_with_target = items.where(ingredient_id: target.id).select(:shopping_list_id)
    items.where(ingredient_id: source.id).where.not(shopping_list_id: lists_with_target)
      .update_all(ingredient_id: target.id)
  end

  # Rows are `{meal_id, row}`, the row being its position in the meal.
  def unconvertible(target, moved_ids)
    return [] if target.omit_from_shopping_list

    measure = IngredientMeasure.new(target)
    MealIngredient.where(id: moved_ids).order(:meal_id, :position).filter_map do |row|
      next unless measure.convert(row.quantity, row.unit).is_a?(IngredientMeasure::Missing)

      { code: "cannot_convert", meal_id: row.meal_id, row: row.position }
    end
  end
end
