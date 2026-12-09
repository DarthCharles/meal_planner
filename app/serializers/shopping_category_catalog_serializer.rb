# One entry of ShoppingCategory.catalog.
class ShoppingCategoryCatalogSerializer < ApplicationResource
  typelize code: CodeTypes::SHOPPING_CATEGORY, position: :number
  attributes :code, :position
end
