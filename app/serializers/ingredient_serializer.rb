# An ingredient with the food list's names and weights, how the household buys
# it, and the units and meals of the household's recipes, from an
# IngredientsQuery entry.
class IngredientSerializer < ApplicationResource
  typelize id: :string, name_es: :string, name_en: :string, synonyms_es: "Array<string>", synonyms_en: "Array<string>",
    shopping_category: CodeTypes::SHOPPING_CATEGORY, recipe_units: CodeTypes.list(CodeTypes::UNIT)
  attributes :id
  typelize :boolean
  attribute(:listed, &:listed?)
  attributes :name_es, :name_en, :synonyms_es, :synonyms_en, :shopping_category
  typelize "string | null"
  attribute(:grams_per_cup) { |entry| Quantity.decimal_text(entry.grams_per_cup) }
  typelize "string | null"
  attribute(:grams_per_piece) { |entry| Quantity.decimal_text(entry.grams_per_piece) }
  one :buying, resource: IngredientBuyingSerializer
  attributes :recipe_units
  many :meals, resource: MealReferenceSerializer
end
