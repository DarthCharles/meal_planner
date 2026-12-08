class MenuMealAssignmentService
  class Error < StandardError
    attr_reader :code, :status

    def initialize(code, status = :unprocessable_content)
      @code = code
      @status = status
      super(code.to_s)
    end
  end

  ID_FIELDS = %w[assignment_id expected_meal_id meal_id].freeze

  # Swaps the meals of two slots on different days.
  def call(menu_id:, assignments:)
    update_schedule(menu_id) do |menu|
      validate_payload!(assignments)
      slots = find_slots!(menu, assignments.pluck("assignment_id"), assignments.pluck("expected_meal_id"))
      meal_ids = assignments.pluck("meal_id")
      validate_swap!(slots, meal_ids)
      # Archived meals already in the menu may move between its slots.
      meals = Meal.preload(:meal_meal_types).where(id: meal_ids).index_by(&:id)
      changes = slots.zip(meals.values_at(*meal_ids))
      changes.each { |slot, meal| validate_destination!(menu, slot, meal) }
      changes.each { |slot, meal| slot.update!(meal: meal) }
    end
  end

  # Active meals tagged for the slot's type and absent from the menu, by name.
  def replacement_candidates(menu_id:, assignment_id:)
    menu = find_menu!(menu_id)
    slot = menu.slots.find_by(id: parse_assignment_id!(assignment_id))
    raise Error.new(:assignment_not_found, :not_found) unless slot

    Meal.active.tagged(slot.meal_type).where.not(id: menu.slots.select(:meal_id)).by_name
      .pluck(:id, :name).map { |id, name| { id: id, name: name } }
  end

  def replace_with_unused_meal(menu_id:, assignment_id:, expected_meal_id:, meal_id:)
    update_schedule(menu_id) do |menu|
      raise Error.new(:invalid_replacement_payload) unless ApplicationRecord.uuid?(expected_meal_id) && ApplicationRecord.uuid?(meal_id)

      slot = find_slots!(menu, [parse_assignment_id!(assignment_id)], [expected_meal_id]).sole
      raise Error.new(:meal_already_scheduled, :conflict) if menu.slots.exists?(meal_id: meal_id)

      meal = Meal.active.preload(:meal_meal_types).find_by(id: meal_id)
      validate_destination!(menu, slot, meal)
      slot.update!(meal: meal)
    end
  end

  private

  def update_schedule(menu_id)
    # The SQLite adapter starts this transaction in immediate mode before reading the schedule.
    Menu.transaction do
      menu = find_menu!(menu_id)
      yield menu
      Menu.with_recipe_details.find(menu.id)
    end
  end

  def find_menu!(id)
    (ApplicationRecord.uuid?(id) && Menu.find_by(id: id)) || raise(Error.new(:menu_not_found, :not_found))
  end

  def parse_assignment_id!(id)
    raise Error.new(:invalid_assignment_id) unless ApplicationRecord.uuid?(id)

    id
  end

  def find_slots!(menu, assignment_ids, expected_meal_ids)
    scheduled = menu.slots.where(id: assignment_ids).index_by(&:id)
    raise Error.new(:assignment_not_found, :not_found) unless scheduled.size == assignment_ids.size

    slots = scheduled.values_at(*assignment_ids)
    raise Error.new(:stale_assignment, :conflict) unless slots.map(&:meal_id) == expected_meal_ids

    slots
  end

  def validate_payload!(assignments)
    # Replacements go through replace_with_unused_meal, which also keeps the meal out of the rest of the week.
    raise Error.new(:invalid_payload) unless assignments.is_a?(Array) && assignments.size == 2

    valid_entries = assignments.all? do |entry|
      entry.is_a?(Hash) && ID_FIELDS.all? { |key| ApplicationRecord.uuid?(entry[key]) }
    end
    raise Error.new(:invalid_payload) unless valid_entries

    ids = assignments.pluck("assignment_id")
    raise Error.new(:duplicate_assignment) unless ids.uniq == ids
  end

  def validate_swap!(slots, meal_ids)
    current_meal_ids = slots.map(&:meal_id)
    if slots.first.weekday == slots.last.weekday || current_meal_ids.first == current_meal_ids.last ||
        meal_ids != current_meal_ids.reverse
      raise Error.new(:invalid_swap)
    end
  end

  def validate_destination!(menu, slot, meal)
    raise Error.new(:meal_not_found) unless meal
    raise Error.new(:incompatible_meal_type) unless meal.tagged?(slot.meal_type)

    # Each request changes at most one slot per day, so all other slots keep their meals.
    if menu.slots.where(weekday: slot.weekday, meal_id: meal.id).where.not(id: slot.id).exists?
      raise Error.new(:duplicate_daily_meal)
    end
  end
end
