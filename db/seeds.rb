# frozen_string_literal: true

# Reference data only. Recipes, ingredients, and menus are never seeded.
Date::DAYNAMES.map(&:downcase).each { |name| Weekday.find_or_create_by!(name: name) }
{ "breakfast" => 10, "lunch" => 20, "dinner" => 30 }.each do |description, schedule_order|
  MealType.find_or_create_by!(description: description) { |type| type.schedule_order = schedule_order }
end
Unit::DEFAULTS.each { |code, name| Unit.find_or_create_by!(code: code) { |unit| unit.name = name } }
