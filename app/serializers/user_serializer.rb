# Public profile fields for the signed-in user.
class UserSerializer < ApplicationResource
  attributes :id, :name, :email, :email_verified
end
