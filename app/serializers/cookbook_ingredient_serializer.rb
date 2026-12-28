# A cookbook row with the shared ingredient's ID, names, and preparation notes.
class CookbookIngredientSerializer < ApplicationResource
  typelize ingredient_id: :string, name_es: :string, name_en: :string, unit: CodeTypes::UNIT,
    note_es: "string | null", note_en: "string | null"
  attributes :ingredient_id, :name_es, :name_en, :unit, :note_es, :note_en
  typelize :string
  attribute(:quantity) { |row| Quantity.format(row.fetch(:quantity)) }
end
