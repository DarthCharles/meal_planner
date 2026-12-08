# One shopping line: the calculator's fields with amounts as decimal strings.
# Takes a calculator line or a stored ShoppingListItem, which keeps the same
# fields (D9).
class ShoppingLineSerializer
  def self.call(line)
    fields = ShoppingListItem::LINE_FIELDS.index_with { |field| line[field] }
    fields.merge(
      quantity: Quantity.decimal_text(fields[:quantity]),
      needed_quantity: Quantity.decimal_text(fields[:needed_quantity])
    )
  end
end
