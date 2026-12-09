# One entry of MealType.catalog.
class MealTypeCatalogSerializer < ApplicationResource
  typelize code: CodeTypes::MEAL_TYPE, position: :number
  attributes :code, :position
end
