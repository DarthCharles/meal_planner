# A ShoppingListService::Check: the item after a check or uncheck, and the
# list version the change produced.
class ShoppingListItemCheckSerializer < ApplicationResource
  one :item, resource: ShoppingListItemSerializer
  typelize version: :number
  attributes :version
end
