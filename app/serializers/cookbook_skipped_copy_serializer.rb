# A skipped cookbook selection and the active meal that covers it.
class CookbookSkippedCopySerializer < ApplicationResource
  typelize code: :string, meal_id: :string
  attributes :code, :meal_id
end
