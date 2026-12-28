# Copies selected starter recipes through the same save path as a typed meal.
# The household lock keeps skip decisions and every save in one transaction.
class CookbookCopyService
  Result = Data.define(:created, :skipped)

  def call(household:, codes:, locale:)
    recipes = selected_recipes(codes, locale)
    household.with_write_lock do
      servings = household.setting.default_people_count
      active = household.meals.active
      copies = active.where(cookbook_code: recipes.pluck(:code)).pluck(:cookbook_code, :id).to_h
      ingredients = Cookbook.ingredients_by_code(recipes)
      names = recipes.map { |recipe| IngredientName.normalize(recipe.fetch(:"name_#{locale}")) }
      names_taken = active.where(normalized_name: names).pluck(:normalized_name, :id).to_h
      created_ids = []
      skipped = []
      saver = MealSaveService.new

      recipes.zip(names).each do |recipe, name|
        code = recipe.fetch(:code)
        if (meal_id = copies[code] || names_taken[name])
          skipped << { code: code, meal_id: meal_id }
        else
          meal = household.meals.build(cookbook_code: code)
          attributes = Cookbook.meal_attributes(recipe, locale: locale, ingredients: ingredients, servings: servings)
          saver.save!(household: household, meal: meal, attributes: attributes)
          created_ids << meal.id
          names_taken[name] = meal.id
        end
      end

      Result.new(created: household.meals.with_recipe.find(created_ids), skipped: skipped)
    end
  end

  private

  def selected_recipes(codes, locale)
    errors = {}
    if codes == []
      errors["codes"] = [{ code: "blank" }]
    elsif !codes.is_a?(Array)
      errors["codes"] = [{ code: "invalid" }]
    else
      codes.each_with_index do |code, index|
        if !code.is_a?(String)
          errors["codes[#{index}]"] = [{ code: "invalid" }]
        elsif !Cookbook::BY_CODE.key?(code)
          errors["codes[#{index}]"] = [{ code: "inclusion" }]
        end
      end
    end

    unless Cookbook::LOCALES.include?(locale)
      errors["locale"] = [{ code: locale.nil? ? "blank" : "inclusion" }]
    end
    raise ApplicationError.validation_failed(errors) if errors.any?

    requested = codes.to_set
    Cookbook::RECIPES.select { |recipe| requested.include?(recipe.fetch(:code)) }
  end
end
