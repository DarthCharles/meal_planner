# A password ticket response. Only the invitation and link routes use these fields.
class PasswordLinkSerializer < ApplicationResource
  typelize set_password_url: :string
  attributes :set_password_url
  typelize :string
  attribute(:expires_at) { |link| link.expires_at.iso8601 }
end
