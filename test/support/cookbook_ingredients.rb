require "csv"

# Builds the actual listed ingredients the cookbook recipes refer to.
module CookbookIngredients
  def load_cookbook_ingredients(recipes = Cookbook::RECIPES)
    foods = CSV.read(Rails.root.join("db/foods.csv"), headers: true).index_by { |row| row.fetch("code") }
    codes = recipes.flat_map { |recipe| recipe.fetch(:ingredients).pluck(:food) }.uniq
    codes.map do |code|
      food = foods.fetch(code)
      create_listed_ingredient(food.fetch("en"), name_es: food.fetch("es"), code: code,
        shopping_category: food.fetch("shopping_category"), grams_per_cup: food["grams_per_cup"],
        grams_per_piece: food["grams_per_piece"], kcal_per_100g: food["kcal_per_100g"])
    end
  end
end
