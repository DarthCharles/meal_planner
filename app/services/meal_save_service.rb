# frozen_string_literal: true

# Saves a meal from its whole document in one transaction: MealForm
# checks every field first and raises ApplicationError `validation_failed`
# with all of them, keyed by index as `ingredients[2].unit`; nothing is
# written then. Returns the meal preloaded for rendering and RecipeWarnings.
class MealSaveService
  Result = Data.define(:meal, :warnings)

  def call(household:, attributes:, meal_id: nil)
    # The SQLite adapter starts this transaction in immediate mode, so the
    # name and ingredient checks hold until the write.
    Meal.transaction do
      meal = meal_id.nil? ? household.meals.build : household.meals.find_uuid!(meal_id)
      form = MealForm.new(household: household, meal: meal, attributes: attributes)
      fields = form.validate
      raise ApplicationError.validation_failed(fields) if fields.any?

      warnings = RecipeWarnings.new(household: household, rows: form.rows).call
      form.save!
      Result.new(meal: household.meals.with_recipe.find(meal.id), warnings: warnings)
    end
  end
end
