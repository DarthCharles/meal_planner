# A SlotOptionsQuery result: meals that can replace the slot's meal, and
# slots whose meal can swap with it.
class SlotOptionsSerializer < ApplicationResource
  typelize :string
  attribute(:slot_id) { |options| options.slot.id }
  many :replacements, resource: SlotReplacementSerializer
  many :swaps, resource: SlotSwapSerializer
end
