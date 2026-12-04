class ShoppingList < ApplicationRecord
  belongs_to :menu
  has_many :items, class_name: "ShoppingListItem", inverse_of: :shopping_list

  validates :from, :to, presence: true
  validates :people_count, positive_integer: true
end
