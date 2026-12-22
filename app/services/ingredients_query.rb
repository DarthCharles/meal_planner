# frozen_string_literal: true

# The ingredients a household can see, each with how the household buys it and
# the units and meals of its own recipes, archived ones included. Listed
# ingredients are shared, so recipe rows are read through the household's
# meals. Runs the same queries for one ingredient as for all of them.
class IngredientsQuery
  Entry = Data.define(:ingredient, :buying, :recipe_units, :meals) do
    delegate :id, :listed?, :name_es, :name_en, :synonyms_es, :synonyms_en, :shopping_category,
      :grams_per_cup, :grams_per_piece, to: :ingredient
  end

  # Entries in server order; `id` narrows them to one ingredient.
  def call(household:, id: nil)
    ingredients = Ingredient.visible_to(household).by_name
    rows = MealIngredient.joins(:meal).where(meals: { household_id: household.id }).preload(:meal)
    if id
      ingredients = ingredients.where(id: id)
      rows = rows.where(ingredient_id: id)
    end
    rows_by_ingredient = rows.group_by(&:ingredient_id)
    ingredients.map { |ingredient| entry(household, ingredient, rows_by_ingredient.fetch(ingredient.id, [])) }
  end

  private

  def entry(household, ingredient, rows)
    Entry.new(
      ingredient: ingredient,
      buying: household.buying_for(ingredient),
      recipe_units: Unit::CODES & rows.map(&:unit),
      meals: rows.map(&:meal).uniq.sort_by { |meal| [meal.normalized_name, meal.id] }
    )
  end
end
