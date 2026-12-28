# Reads the shared cookbook and marks recipes with the household's active copy.
class CookbookQuery
  def call(household:)
    recipes = Cookbook::RECIPES
    ingredients = Cookbook.ingredients_by_code(recipes)
    copies = household.meals.active.where(cookbook_code: Cookbook::BY_CODE.keys).pluck(:cookbook_code, :id).to_h
    servings = household.setting.default_people_count

    recipes.map do |recipe|
      recipe = Cookbook.scale(recipe, servings: servings)
      rows = recipe.fetch(:ingredients).map do |row|
        ingredient = ingredients.fetch(row.fetch(:food))
        { ingredient_id: ingredient.id, name_es: ingredient.name_es, name_en: ingredient.name_en,
          quantity: row.fetch(:quantity), unit: row.fetch(:unit), note_es: row[:note_es], note_en: row[:note_en] }
      end
      recipe.merge(meal_id: copies[recipe.fetch(:code)], ingredients: rows)
    end
  end
end
