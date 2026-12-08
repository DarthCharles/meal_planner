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

  def call(menu_id:, assignments:)
    update_schedule(menu_id) do |schedule|
      validate_payload!(assignments)
      slots = find_slots!(schedule, assignments.pluck("assignment_id"), assignments.pluck("expected_meal_id"))
      meal_ids = assignments.pluck("meal_id")
      validate_swap!(slots, slots.map(&:meal_id), meal_ids)
      meals = Meal.includes(:meal_types).where(id: meal_ids).index_by(&:id)
      changes = slots.zip(meals.values_at(*meal_ids))
      changes.each { |slot, meal| validate_destination!(slot, meal) }
      changes.each { |slot, meal| slot.update!(meal: meal) }
    end
  end

  def replacement_candidates(menu_id:, assignment_id:)
    schedule = menu_schedule(find_menu!(menu_id))
    slot = schedule.find_by(id: parse_assignment_id!(assignment_id))
    raise Error.new(:assignment_not_found, :not_found) unless slot
    raise Error.new(:unassigned_slot) unless slot.meal_type_id

    Meal.where(id: MealMealType.where(meal_type_id: slot.meal_type_id).select(:meal_id))
      .where.not(id: schedule.select(:meal_id))
      .order(:id)
      .pluck(:id, :name)
      .map { |id, name| { id: id, name: name } }
  end

  def replace_with_unused_meal(menu_id:, assignment_id:, expected_meal_id:, meal_id:)
    update_schedule(menu_id) do |schedule|
      unless positive_integer?(expected_meal_id) && positive_integer?(meal_id)
        raise Error.new(:invalid_replacement_payload)
      end

      slot = find_slots!(schedule, [parse_assignment_id!(assignment_id)], [expected_meal_id]).sole
      if schedule.exists?(meal_id: meal_id)
        raise Error.new(:meal_already_scheduled, :conflict)
      end

      meal = Meal.includes(:meal_types).find_by(id: meal_id)
      validate_destination!(slot, meal)
      slot.update!(meal: meal)
    end
  end

  private

  def update_schedule(menu_id)
    # The SQLite adapter starts this transaction in immediate mode before reading the schedule.
    Menu.transaction do
      menu = find_menu!(menu_id)
      yield menu_schedule(menu)
      Menu.with_recipe_details.find(menu.id)
    end
  end

  def find_menu!(id)
    Menu.find_by(id: id) || raise(Error.new(:menu_not_found, :not_found))
  end

  def menu_schedule(menu)
    DailyMeal.where(day_id: menu.days.select(:id))
  end

  def parse_assignment_id!(id)
    raise Error.new(:invalid_assignment_id) unless id.to_s.match?(/\A[1-9][0-9]*\z/)

    id.to_i
  end

  def find_slots!(schedule, assignment_ids, expected_meal_ids)
    scheduled = schedule.where(id: assignment_ids).index_by(&:id)
    raise Error.new(:assignment_not_found, :not_found) unless scheduled.size == assignment_ids.size

    slots = scheduled.values_at(*assignment_ids)
    raise Error.new(:stale_assignment, :conflict) unless slots.map(&:meal_id) == expected_meal_ids

    slots
  end

  def positive_integer?(value)
    value.is_a?(Integer) && value.positive?
  end

  def validate_payload!(assignments)
    # Replacements go through replace_with_unused_meal, which also keeps the meal out of the rest of the week.
    raise Error.new(:invalid_payload) unless assignments.is_a?(Array) && assignments.size == 2

    valid_entries = assignments.all? do |entry|
      entry.is_a?(Hash) && ID_FIELDS.all? { |key| positive_integer?(entry[key]) }
    end
    raise Error.new(:invalid_payload) unless valid_entries

    ids = assignments.pluck("assignment_id")
    raise Error.new(:duplicate_assignment) unless ids.uniq == ids
  end

  def validate_swap!(slots, current_meal_ids, meal_ids)
    if slots.first.day_id == slots.last.day_id || current_meal_ids.first == current_meal_ids.last ||
        meal_ids != current_meal_ids.reverse
      raise Error.new(:invalid_swap)
    end
  end

  def validate_destination!(slot, meal)
    raise Error.new(:meal_not_found) unless meal

    raise Error.new(:unassigned_slot) unless slot.meal_type_id

    unless meal.meal_types.any? { |meal_type| meal_type.id == slot.meal_type_id }
      raise Error.new(:incompatible_meal_type)
    end

    # Each request changes at most one slot per day, so all other slots keep their meals.
    if DailyMeal.where(day_id: slot.day_id, meal_id: meal.id).where.not(id: slot.id).exists?
      raise Error.new(:duplicate_daily_meal)
    end
  end
end
