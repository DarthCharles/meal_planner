# One entry of Unit.catalog. `factor` is null for `package`.
class UnitCatalogSerializer < ApplicationResource
  typelize code: CodeTypes::UNIT, position: :number, dimension: CodeTypes::UNIT_DIMENSION,
    base_unit: CodeTypes::BASE_UNIT, factor: "number | null"
  attributes :code, :position, :dimension, :base_unit, :factor
end
