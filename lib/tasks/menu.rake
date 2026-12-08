# frozen_string_literal: true

namespace :menu do
  desc "Generate the weekly menu for next Monday–Sunday unless it exists (run Sunday 06:00 UTC)"
  task generate: :environment do
    week_start = MenuGenerationService.next_monday(from: Time.current.utc)
    week = "#{week_start} – #{week_start.next_day(6)}"
    if MenuGenerationService.new.call(week_start: week_start, replace: false)
      puts "Created menu for #{week}"
    else
      puts "A menu for #{week} already exists; it was kept"
    end
  end
end
