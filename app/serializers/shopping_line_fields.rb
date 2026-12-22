# The fields a calculator line and a stored item share: the amount as a decimal
# string, and the names and section read from the ingredient.
module ShoppingLineFields
  def line_attributes
    typelize ingredient_id: :string
    attributes :ingredient_id
    typelize :string
    attribute(:name_es) { |line| line.ingredient.name_es }
    typelize :string
    attribute(:name_en) { |line| line.ingredient.name_en }
    typelize shopping_category: CodeTypes::SHOPPING_CATEGORY
    attribute(:shopping_category) { |line| line.ingredient.shopping_category }
    typelize :string
    attribute(:quantity) { |line| Quantity.decimal_text(line.quantity) }
    typelize unit: CodeTypes::UNIT, package_name: CodeTypes.nullable(CodeTypes::PACKAGE_NAME), brand: "string | null", approximate: :boolean
    attributes :unit, :package_name, :brand, :approximate
  end
end
