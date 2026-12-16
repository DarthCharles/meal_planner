# frozen_string_literal: true

namespace :menu do
  desc "Generate next week's menu for each active household in APP_TIME_ZONE"
  task generate: :environment do
    week = MenuGenerationService.next_week
    first_failure = nil
    Household.active.find_each do |household|
      begin
        MenuGenerationService.new.create(household: household, week_start: week.start)
        puts "Household #{household.id}: created menu for #{week}"
      rescue StandardError => error
        if error.is_a?(ApplicationError) && error.code == "menu_exists"
          puts "Household #{household.id}: a menu for #{week} already exists; it was kept"
        else
          first_failure ||= error
          warn "Household #{household.id}: menu for #{week} failed (#{error.class}: #{error.message})"
        end
      end
    end
    raise first_failure if first_failure
  end
end
