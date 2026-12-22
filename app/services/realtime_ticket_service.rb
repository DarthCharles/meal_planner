# Issues short-lived Cable tickets and exchanges each for one membership ID.
class RealtimeTicketService
  Result = Data.define(:ticket, :expires_at)
  LIFETIME = 30.seconds
  FORMAT = /\A[A-Za-z0-9_-]{43}\z/

  def issue(membership_id:)
    ticket = SecureRandom.urlsafe_base64(32)
    membership = Membership.active_account.find_by(id: membership_id)
    raise ApplicationError.unauthenticated(:unauthenticated) unless membership

    membership.household.with_write_lock do
      unless Membership.active_account.exists?(membership_id)
        raise ApplicationError.unauthenticated(:unauthenticated)
      end

      now = Time.current.floor(3)
      expires_at = now + LIFETIME
      RealtimeTicket.where(expires_at: ..now).delete_all
      RealtimeTicket.create!(membership_id: membership_id, digest: Digest::SHA256.hexdigest(ticket),
        expires_at: expires_at)
      Result.new(ticket: ticket, expires_at: expires_at)
    end
  rescue ActiveRecord::RecordNotFound
    raise ApplicationError.unauthenticated(:unauthenticated)
  end

  def consume(ticket:)
    return unless ticket.is_a?(String) && FORMAT.match?(ticket)

    RealtimeTicket.transaction do
      row = RealtimeTicket.lock.find_by(digest: Digest::SHA256.hexdigest(ticket))
      next unless row && Membership.active_account.exists?(row.membership_id)
      next unless row.expires_at > Time.current

      row.delete
      row.membership_id
    end
  end
end
