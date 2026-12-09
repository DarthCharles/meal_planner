# The calculator line fields, with amounts as decimal strings. Calculator
# lines are hashes and stored items are ShoppingListItem records with the same
# fields; both answer `[]` with a field name. Stored leftovers come back from
# JSON with string keys.
module ShoppingLineFields
  def line_attributes
    typelize ingredient_id: "string | null", name: :string, shopping_category: CodeTypes::SHOPPING_CATEGORY
    attributes :ingredient_id, :name, :shopping_category
    typelize "string | null"
    attribute(:quantity) { |line| Quantity.decimal_text(line[:quantity]) }
    typelize unit: CodeTypes.nullable(CodeTypes::SHOPPING_UNIT), package_name: CodeTypes.nullable(CodeTypes::PACKAGE_NAME)
    attributes :unit, :package_name
    typelize "string | null"
    attribute(:needed_quantity) { |line| Quantity.decimal_text(line[:needed_quantity]) }
    typelize needed_unit: CodeTypes.nullable(CodeTypes::SHOPPING_UNIT)
    attributes :needed_unit
    many :leftovers, resource: ShoppingLeftoverSerializer, source: proc { self[:leftovers].map(&:symbolize_keys) }
    typelize status: CodeTypes::LINE_STATUS, missing_equivalence: CodeTypes.nullable(CodeTypes::MISSING_EQUIVALENCE),
      meal_ids: "string[]"
    attributes :status, :missing_equivalence, :meal_ids
  end
end
