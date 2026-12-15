# The stored shared shopping list, from a ShoppingListService::Result: the list
# and whether it is stale. Meals deleted since the list was saved are left out
# of `meals_without_ingredients`.
class ShoppingListSerializer < ApplicationResource
  extend WeekFields

  def self.call(result, household:)
    list = result.list
    ids = list.meals_without_ingredients + list.items.flat_map(&:meal_ids)
    meals = household.meals.where(id: ids).select(:id, :name).index_by(&:id)
    new(result, params: { meals: meals, meal_ids: meals.keys.to_set }).serializable_hash
  end

  typelize :string
  attribute(:id) { |result| result.list.id }
  typelize :string
  attribute(:menu_id) { |result| result.list.menu_id }
  week_attributes { |result| result.list.menu.week }
  typelize :number
  attribute(:people_count) { |result| result.list.people_count }
  typelize :number
  attribute(:version) { |result| result.list.version }
  typelize stale: :boolean
  attributes :stale
  many :categories, resource: ShoppingCategoryCatalogSerializer, source: proc { ShoppingCategory.catalog }
  many :items, resource: ShoppingListItemSerializer, source: proc { ShoppingCategory.sort_lines(list.items) }
  many :meals_without_ingredients, resource: MealReferenceSerializer, source: proc { |params|
    list.meals_without_ingredients.filter_map { |id| params.fetch(:meals)[id] }
  }
end
