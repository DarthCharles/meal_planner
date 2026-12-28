# The meals created and the selections already present, each in cookbook order.
class CookbookCopiesSerializer < ApplicationResource
  many :created, resource: MealSerializer
  many :skipped, resource: CookbookSkippedCopySerializer
end
