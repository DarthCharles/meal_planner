# frozen_string_literal: true

# Saves how a household buys any ingredient it can see, replacing its whole
# answer, under the household lock. BuyingForm reports every field error before
# the recipes are checked; nothing is written unless both pass. Returns the
# IngredientsQuery entry.
class IngredientBuyingService
  def call(household:, id:, attributes:)
    household.with_write_lock do
      ingredient = Ingredient.visible_to(household).find_uuid!(id)
      form = BuyingForm.new(answer: household.buying_for(ingredient), attributes: attributes)
      fields = form.validate
      raise ApplicationError.validation_failed(fields) if fields.any?

      require_no_package_rows!(household, ingredient) unless form.answer.buy_by == "package"
      household.save_buying!(form.answer)
      IngredientsQuery.new.call(household: household, id: ingredient.id).sole
    end
  end

  private

  # A row in `package` counts the household's package, so the answer stays
  # while a recipe, archived or not, has one.
  def require_no_package_rows!(household, ingredient)
    meal_ids = MealIngredient.joins(:meal).where(meals: { household_id: household.id }, ingredient_id: ingredient.id, unit: "package")
      .distinct.order(:meal_id).pluck(:meal_id)
    raise ApplicationError.conflict(:used_in_packages, meal_ids: meal_ids) if meal_ids.any?
  end
end
