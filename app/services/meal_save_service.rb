# frozen_string_literal: true

# Saves a meal from its whole document in one transaction: MealForm
# checks every field first and raises ApplicationError `validation_failed`
# with all of them, keyed by index as `ingredients[2].unit`; nothing is
# written then. Returns the meal preloaded for rendering and RecipeWarnings.
class MealSaveService
  Result = Data.define(:meal, :warnings)

  def call(household:, attributes:, meal_id: nil)
    household.with_write_lock do
      meal = meal_id.nil? ? household.meals.build : household.meals.find_uuid!(meal_id)
      warnings = save!(household: household, meal: meal, attributes: attributes)
      Result.new(meal: household.meals.with_recipe.find(meal.id), warnings: warnings)
    end
  end

  # The caller holds the household write lock. A batch can preload its meals together.
  def save!(household:, meal:, attributes:)
    form = MealForm.new(household: household, meal: meal, attributes: attributes)
    fields = form.validate
    raise ApplicationError.validation_failed(fields) if fields.any?

    warnings = RecipeWarnings.new(rows: form.rows).call
    form.save!
    warnings
  end
end
