# A single-use Cable credential stored as a digest.
class RealtimeTicket < ApplicationRecord
  belongs_to :membership
end
