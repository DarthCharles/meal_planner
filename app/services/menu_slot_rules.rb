# frozen_string_literal: true

# Which meal may fill a slot of a saved menu (D24, D28). MenuSlotEditService
# enforces these rules and SlotOptionsQuery lists what passes them, so a
# slot's options are exactly the edits the server accepts. Each check returns
# the ApplicationError that refuses the edit, or nil when it is allowed.
class MenuSlotRules
  attr_reader :slots

  # The menu's slots with their meals' types and preferred weekdays.
  def self.for(menu) = new(menu.slots.preload(meal: Meal::TAGS).to_a)

  def initialize(slots)
    @slots = slots
  end

  def slot!(id)
    @slots.find { |slot| slot.id == id } || raise(ApplicationError.not_found(:slot_not_found, slot_id: id))
  end

  # Exchanging the meals of slots `a` and `b`. Archived meals already in the
  # menu may move, and preferred days never block.
  def swap_error(a, b)
    reason = if a.id == b.id then :same_slot
    elsif a.weekday == b.weekday then :same_day
    elsif a.meal_id == b.meal_id then :same_meal
    end
    return ApplicationError.invalid(:invalid_swap, reason: reason) if reason

    moves = [[b.meal, a], [a.meal, b]]
    moves.each { |meal, slot| return incompatible(slot, meal) unless meal.tagged?(slot.meal_type) }
    # The two slots are on different days, so each day keeps every other slot.
    moves.each { |meal, slot| return ApplicationError.invalid(:duplicate_daily_meal) if elsewhere_on_day?(meal, slot) }
    nil
  end

  def swap?(a, b) = swap_error(a, b).nil?

  # Putting `meal` (nil when it does not exist) into `slot`: an active meal
  # tagged for the slot's type that appears nowhere in the menu.
  def replacement_error(slot, meal)
    return ApplicationError.invalid_field(:meal_id, :not_found) unless meal
    return ApplicationError.invalid_field(:meal_id, :archived) if meal.archived?
    return incompatible(slot, meal) unless meal.tagged?(slot.meal_type)

    scheduled = @slots.select { |other| other.meal_id == meal.id }
    ApplicationError.conflict(:meal_already_scheduled, slot_ids: sorted(scheduled).map(&:id)) if scheduled.any?
  end

  def replacement?(slot, meal) = replacement_error(slot, meal).nil?

  # Monday first, then catalog meal type order.
  def sorted(slots) = slots.sort_by { |slot| [slot.weekday, MealType.position(slot.meal_type)] }

  private

  def incompatible(slot, meal)
    ApplicationError.invalid(:incompatible_meal_type, slot_id: slot.id, meal_id: meal.id, meal_type: slot.meal_type)
  end

  def elsewhere_on_day?(meal, slot)
    @slots.any? { |other| other.weekday == slot.weekday && other.id != slot.id && other.meal_id == meal.id }
  end
end
