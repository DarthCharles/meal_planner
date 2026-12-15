# A ShoppingListService::Check: the item after a check or uncheck, and the
# list version the change produced.
class ShoppingListItemCheckSerializer < ApplicationResource
  def self.call(check, household:)
    params = ShoppingListItemSerializer.household_params(item: check.item, household: household)
    new(check, params: params).serializable_hash
  end

  one :item, resource: ShoppingListItemSerializer
  typelize version: :number
  attributes :version
end
