# Manages household accounts, keeping Auth0 calls outside write transactions.
class HouseholdAccountService
  Invitation = Data.define(:member, :set_password_url, :expires_at)

  def initialize(management: Auth0ManagementClient.instance)
    @management = management
  end

  def rename(household:, actor_id:, name:)
    household.with_write_lock do
      with_owner(household, actor_id) do
        household.update!(name: name)
        HouseholdQuery.new.call(household: household)
      end
    end
  end

  def invite(household:, actor_id:, email:, name:)
    with_owner(household, actor_id) do
      form = MemberInvitationForm.new(email: email, name: name)
      raise ApplicationError.from_errors(form.errors) unless form.valid?
      raise ApplicationError.conflict(:email_taken) if User.exists?(email: form.email)

      subject = @management.create_login(email: form.email, name: form.name)
      user = User.new(issuer: Rails.application.config.x.auth0.issuer,
        subject: subject, email: form.email, name: form.name)
      member, link = save_invitation(household, user, actor_id)
      Invitation.new(member: member, **link.to_h)
    end
  end

  def set_password_link(household:, actor_id:, id:)
    with_owner(household, actor_id) do
      membership = members(household).find_uuid!(id, not_found: :member_not_found)
      raise ApplicationError.conflict(:member_joined) unless membership.invited?

      @management.create_password_link(subject: membership.user.subject)
    end
  end

  def remove(household:, actor_id:, id:)
    with_owner(household, actor_id) do |owner|
      membership = members(household).find_uuid!(id, not_found: :member_not_found)
      raise ApplicationError.conflict(:cannot_remove_self) if membership.id == owner.id

      delete_account(household, membership)
    end
  end

  def leave(household:, actor_id:)
    membership = actor(household, actor_id)
    if membership.owner? && !joined_peers(membership).exists?
      invites = members(household).invited.where.not(id: actor_id).order(:created_at, :id)
      while (invite = invites.limit(1).to_a.first)
        delete_account(household, invite)
      end
      return if soft_delete_household(household, membership)
    end
    delete_account(household, membership)
  end

  private

  def members(household) = household.memberships.active_account.preload(:user)

  def joined_peers(membership)
    members(membership.household).joined.where.not(id: membership.id)
  end

  def actor(household, actor_id)
    membership = members(household).find_by(id: actor_id)
    membership || raise(ApplicationError.unauthenticated(:unauthenticated))
  end

  def with_owner(household, actor_id)
    membership = actor(household, actor_id)
    raise ApplicationError.forbidden(:owner_required) unless membership.owner?

    yield membership
  end

  def save_invitation(household, user, actor_id)
    link = @management.create_password_link(subject: user.subject)
    member = household.with_write_lock do
      with_owner(household, actor_id) do
        user.save!
        household.memberships.create!(user: user, role: "member")
      end
    end
    [member, link]
  rescue StandardError => error
    # A callback can provision this login before the invitation commits.
    login_taken = begin
      User.exists?(issuer: user.issuer, subject: user.subject)
    rescue ActiveRecord::ActiveRecordError
      # Without a database answer, cleanup could delete a working login.
      raise error, cause: error.cause
    end
    unless login_taken
      compensate("Auth0 cleanup failed: delete login #{user.subject} in the dashboard") do
        @management.delete_login(subject: user.subject)
      end
    end
    if error.is_a?(ActiveRecord::RecordNotUnique) && (login_taken || User.exists?(email: user.email))
      raise ApplicationError.conflict(:email_taken), cause: nil
    end

    raise
  end

  def delete_account(household, membership)
    @management.delete_login(subject: membership.user.subject)
    household.with_write_lock do |transaction|
      membership = household.memberships.active.find_by(id: membership.id)
      next unless membership

      transaction.after_commit { ApplicationCable::Connection.disconnect_membership(membership_id: membership.id) }
      if membership.owner?
        successor = joined_peers(membership).order(:joined_at, :created_at, :id).first
        # The last eligible successor can leave while Auth0 is deleting the owner's login.
        next mark_household_deleted(membership) unless successor
      end

      user = membership.user
      membership.destroy!
      user.destroy!
      successor&.update!(role: "owner")
    end
  end

  def soft_delete_household(household, membership)
    user = membership.user
    @management.set_blocked(subject: user.subject, blocked: true)
    begin
      deleted = household.with_write_lock do |transaction|
        membership = household.memberships.active.find_by(id: membership.id)
        next true if household.deleted_at?
        next false unless membership&.owner? && !joined_peers(membership).exists?

        mark_household_deleted(membership)
        transaction.after_commit { ApplicationCable::Connection.disconnect_membership(membership_id: membership.id) }
        true
      end
    rescue StandardError
      unblock_login(user)
      raise
    end
    unblock_login(user) unless deleted
    deleted
  end

  def unblock_login(user)
    compensate("Auth0 cleanup failed: unblock login #{user.subject} in the dashboard") do
      @management.set_blocked(subject: user.subject, blocked: false)
    end
  end

  # Restoring the household must not bring back its owner's sessions.
  def mark_household_deleted(membership)
    now = Time.current
    membership.household.update!(deleted_at: now)
    membership.update!(deleted_at: now)
    membership.user.update!(deleted_at: now)
    Session.where(user_id: membership.user_id).delete_all
  end

  def compensate(message)
    yield
  rescue ApplicationError, Auth0ManagementClient::LoginNotFound
    Rails.logger.error(message)
  end
end
