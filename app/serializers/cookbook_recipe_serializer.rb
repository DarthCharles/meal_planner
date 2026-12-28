# A bilingual cookbook recipe and its active copy in the requesting household.
class CookbookRecipeSerializer < ApplicationResource
  typelize code: :string, name_es: :string, name_en: :string, instructions_es: :string, instructions_en: :string,
    servings: :number, meal_types: CodeTypes.list(CodeTypes::MEAL_TYPE), meal_id: "string | null"
  attributes :code, :name_es, :name_en, :instructions_es, :instructions_en, :servings, :meal_types, :meal_id
  many :ingredients, resource: CookbookIngredientSerializer
end
