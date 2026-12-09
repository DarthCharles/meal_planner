# The shopping list preview of a ShoppingListCalculator: calculator lines for
# the menu, nothing saved.
class ShoppingListPreviewSerializer < ApplicationResource
  extend WeekFields

  typelize :string
  attribute(:menu_id) { |calculator| calculator.menu.id }
  week_attributes { |calculator| calculator.menu.week }
  typelize :number
  attribute(:people_count) { |calculator| calculator.menu.people_count }
  many :categories, resource: ShoppingCategoryCatalogSerializer, source: proc { ShoppingCategory.catalog }
  many :items, resource: ShoppingLineSerializer, source: proc { ShoppingCategory.sort_lines(lines) }
  many :meals_without_ingredients, resource: MealReferenceSerializer, source: proc {
    meals = menu.slots.to_h { |slot| [slot.meal.id, slot.meal] }
    meals_without_ingredients.filter_map { |id| meals[id] }
  }
end
