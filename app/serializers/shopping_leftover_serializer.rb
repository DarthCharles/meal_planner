# An amount of a shopping line that could not convert to the line's unit, in
# its recipe unit.
class ShoppingLeftoverSerializer < ApplicationResource
  typelize quantity: :string, unit: CodeTypes::UNIT
  attributes :quantity, :unit
end
