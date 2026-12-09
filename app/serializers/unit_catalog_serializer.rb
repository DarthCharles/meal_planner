# One entry of Unit.catalog. `factor` is null for `package`.
class UnitCatalogSerializer < ApplicationResource
  attributes :code, :position, :dimension, :base_unit, :factor
end
