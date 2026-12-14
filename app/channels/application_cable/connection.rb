module ApplicationCable
  # Realtime connections are closed until authenticated tickets are available.
  class Connection < ActionCable::Connection::Base
    def connect
      reject_unauthorized_connection
    end
  end
end
