class ShoppingList < ApplicationRecord
  belongs_to :menu
  # Items are deleted by the database with the list.
  has_many :items, class_name: "ShoppingListItem", inverse_of: :shopping_list

  validates :people_count, numericality: { only_integer: true, in: Menu::PEOPLE_COUNT }
  validates :version, numericality: { only_integer: true, greater_than: 0 }
end
