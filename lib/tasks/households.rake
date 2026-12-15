# frozen_string_literal: true

namespace :households do
  desc "Assign the existing user (ISSUER and SUBJECT) as owner of the memberless household"
  task claim: :environment do
    result = HouseholdClaimService.new.call(issuer: ENV["ISSUER"], subject: ENV["SUBJECT"])
    action = result.claimed ? "Claimed" : "Already owns"
    puts "#{action} household #{result.membership.household_id}"
  rescue HouseholdClaimService::Error => error
    abort error.message
  end
end
