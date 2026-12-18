# Exchanges authenticated API access for a Cable ticket.
class RealtimeTicketsController < ApplicationController
  def create
    ticket = RealtimeTicketService.new.issue(membership_id: current_membership.id)
    render json: { data: RealtimeTicketSerializer.call(ticket) }, status: :created
  end
end
