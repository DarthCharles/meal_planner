# frozen_string_literal: true

# Creates, changes, and deletes a household's additions under the household
# lock. Listed ingredients are not found here. Saves return the
# IngredientsQuery entry.
class IngredientService
  def create(household:, attributes:)
    household.with_write_lock do
      ingredient = household.ingredients.new
      apply(ingredient, attributes)
      ingredient.save!
      entry(household, ingredient)
    end
  end

  # Attributes left out keep their values. Saved shopping lists read the name
  # and section from the ingredient, so a change to either reaches them.
  def update(household:, id:, attributes:)
    household.with_write_lock do
      ingredient = household.ingredients.find_uuid!(id)
      apply(ingredient, attributes)
      shown_on_lists = ingredient.name_es_changed? || ingredient.shopping_category_changed?
      ingredient.save!
      ShoppingListService.new.ingredient_changed(household: household, ingredient_id: ingredient.id) if shown_on_lists
      entry(household, ingredient)
    end
  end

  # A recipe row in any meal, archived or not, keeps its ingredient. The buying
  # answer and saved shopping lines are deleted with it.
  def destroy(household:, id:)
    household.with_write_lock do
      ingredient = household.ingredients.find_uuid!(id)
      meal_ids = ingredient.meal_ingredients.distinct.order(:meal_id).pluck(:meal_id)
      raise ApplicationError.conflict(:ingredient_in_use, meal_ids: meal_ids) if meal_ids.any?

      ShoppingListService.new.ingredient_changed(household: household, ingredient_id: ingredient.id)
      ingredient.destroy!
    end
  end

  private

  # Puts the sent attributes on the addition, or raises with every field error.
  def apply(ingredient, attributes)
    fields = AdditionForm.new(ingredient: ingredient, attributes: attributes).validate
    raise ApplicationError.validation_failed(fields) if fields.any?
  end

  def entry(household, ingredient) = IngredientsQuery.new.call(household: household, id: ingredient.id).sole
end
