# Where the browser goes after signing out, to end the Auth0 session too.
class SignOutSerializer < ApplicationResource
  typelize sign_out_url: :string
  attributes :sign_out_url
end
