# A local user identified by their Auth0 issuer and subject.
class User < ApplicationRecord
  has_one :membership
end
