namespace :households do
  desc "Restore a household within 30 days of deletion (ID=household-id)"
  task restore: :environment do
    id = ENV["ID"].presence || abort("Usage: bin/rails households:restore ID=household-id")
    result = HouseholdRetentionService.new.restore(id: id)
    puts "Restored household #{result.household_id}"
  rescue HouseholdRetentionService::RestoreError, ApplicationError => error
    abort error.message
  end

  desc "Permanently delete households whose 30-day restore window has passed"
  task purge: :environment do
    service = HouseholdRetentionService.new
    first_failure = nil
    service.expired_households.find_each do |household|
      service.purge(household: household)
    rescue StandardError => error
      first_failure ||= error
      code = error.is_a?(ApplicationError) ? error.code : error.class.name
      warn "Household #{household.id}: purge failed (#{code})"
    end
    raise first_failure if first_failure
  end
end
