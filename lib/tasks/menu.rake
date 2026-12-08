# frozen_string_literal: true

namespace :menu do
  desc "Generate the weekly menu for the week after today unless it exists (run Sunday 06:00 UTC)"
  task generate: :environment do
    week = MenuGenerationService.next_week
    if MenuGenerationService.new.call(week: week, replace: false)
      puts "Created menu for #{week}"
    else
      puts "A menu for #{week} already exists; it was kept"
    end
  end
end
