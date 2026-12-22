# Restores households in the grace period and permanently deletes expired households.
class HouseholdRetentionService
  GRACE_PERIOD = 30.days
  Result = Data.define(:household_id)

  class RestoreError < StandardError; end

  def initialize(management: Auth0ManagementClient.instance, now: Time.current)
    @management = management
    @cutoff = now - GRACE_PERIOD
  end

  def restore(id:)
    household = Household.where(deleted_at: @cutoff..).find_uuid(id)
    raise RestoreError, "Household is outside the restore window or was not found" unless household

    membership = household.memberships.find_by(role: "owner")
    raise RestoreError, "The household has no owner. This household cannot be restored." unless membership

    user = membership.user
    @management.set_blocked(subject: user.subject, blocked: false)
    household.with_write_lock do
      if household.deleted_at?
        owner = household.memberships.find_by(id: membership.id, role: "owner")
        unless household.deleted_at >= @cutoff && owner
          raise RestoreError, "Household is outside the restore window or its owner changed"
        end

        household.update!(deleted_at: nil)
        owner.update!(deleted_at: nil)
        owner.user.update!(deleted_at: nil)
      end
    end
    Result.new(household_id: household.id)
  rescue Auth0ManagementClient::LoginNotFound
    raise RestoreError, "The owner's Auth0 login was deleted. This household cannot be restored."
  end

  def expired_households = Household.where(deleted_at: ...@cutoff)

  def purge(household:)
    return unless expired_households.exists?(household.id)

    accounts = household.memberships.order(:id).preload(:user).map(&:user)
    accounts.each { |user| @management.delete_login(subject: user.subject) }
    household.with_write_lock do
      next unless household.deleted_at && household.deleted_at < @cutoff

      user_ids = household.memberships.pluck(:user_id)
      # Menus own the slots that reference meals. Meals own recipe rows
      # that reference ingredients. Answers about listed ingredients outlive
      # the household's own.
      Menu.where(household_id: household.id).delete_all
      Meal.where(household_id: household.id).delete_all
      HouseholdIngredient.where(household_id: household.id).delete_all
      Ingredient.where(household_id: household.id).delete_all
      HouseholdSetting.where(household_id: household.id).delete_all
      Membership.where(household_id: household.id).delete_all
      User.where(id: user_ids).delete_all
      household.destroy!
    end
  end
end
