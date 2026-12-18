# Issues short-lived Cable tickets and exchanges each for one membership ID.
class RealtimeTicketService
  Result = Data.define(:ticket, :expires_at)
  LIFETIME = 30.seconds
  FORMAT = /\A[A-Za-z0-9_-]{43}\z/

  def issue(membership_id:)
    ticket = SecureRandom.urlsafe_base64(32)
    RealtimeTicket.transaction do
      unless Membership.active_account.exists?(membership_id)
        raise ApplicationError.forbidden(:account_required)
      end

      now = Time.current.floor(3)
      expires_at = now + LIFETIME
      RealtimeTicket.where(expires_at: ..now).delete_all
      RealtimeTicket.create!(membership_id: membership_id, digest: Digest::SHA256.hexdigest(ticket),
        expires_at: expires_at)
      Result.new(ticket: ticket, expires_at: expires_at)
    end
  end

  def consume(ticket:)
    return unless ticket.is_a?(String) && FORMAT.match?(ticket)

    RealtimeTicket.transaction do
      # SQLite takes the write lock on the first query. Check the clock after
      # acquiring it so waiting for a writer cannot extend a ticket's lifetime.
      matching = RealtimeTicket.where(digest: Digest::SHA256.hexdigest(ticket))
      membership_id = matching.pick(:membership_id)
      next unless membership_id && Membership.active_account.exists?(membership_id)

      membership_id if matching.where("expires_at > ?", Time.current).delete_all == 1
    end
  end
end
