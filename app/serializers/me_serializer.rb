# The signed-in user's profile and household context.
class MeSerializer < ApplicationResource
  one :user, resource: UserSerializer

  typelize "null"
  attribute(:household) { nil }
end
