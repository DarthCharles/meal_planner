# The one-time credential and its expiry for an Action Cable connection.
class RealtimeTicketSerializer < ApplicationResource
  typelize ticket: :string
  attributes :ticket

  typelize :string
  attribute(:expires_at) { |result| result.expires_at.utc.iso8601(3) }
end
