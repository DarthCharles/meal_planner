# A meal named by another resource.
class MealReferenceSerializer < ApplicationResource
  typelize_from Meal
  attributes :id, :name
end
