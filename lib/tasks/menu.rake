# frozen_string_literal: true

namespace :menu do
  desc "Generate the menu for the week after today in APP_TIME_ZONE unless it exists"
  task generate: :environment do
    week = MenuGenerationService.next_week
    MenuGenerationService.new.create(week_start: week.start)
    puts "Created menu for #{week}"
  rescue ApplicationError => error
    raise unless error.code == "menu_exists"

    puts "A menu for #{week} already exists; it was kept"
  end
end
