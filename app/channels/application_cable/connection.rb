module ApplicationCable
  # Authenticates Cable connections with a single-use ticket after the origin check.
  class Connection < ActionCable::Connection::Base
    identified_by :membership_id

    def connect
      self.membership_id = RealtimeTicketService.new.consume(ticket: request.query_parameters["ticket"])
      reject_unauthorized_connection unless membership_id
    rescue ActionController::BadRequest
      reject_unauthorized_connection
    rescue ActiveRecord::StatementInvalid => error
      raise unless DatabaseError.busy?(error)

      close(reason: "database_busy", reconnect: true)
      # Abort handle_open before it sends a welcome or registers the socket.
      # Cable sends its unauthorized frame only if the socket is still open.
      raise ActionCable::Connection::Authorization::UnauthorizedError
    end

    # A failed broadcast is logged because the account change has already committed.
    def self.disconnect_membership(membership_id:)
      ActionCable.server.remote_connections.where(membership_id: membership_id).disconnect(reconnect: false)
    rescue StandardError => error
      Rails.logger.error("Cable disconnect failed for membership #{membership_id}: #{error.class}: #{error.message}")
    end
  end
end
