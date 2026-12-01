class MenuMealAssignmentService
  class Error < StandardError
    attr_reader :code, :status

    def initialize(code, status = :unprocessable_entity)
      @code = code
      @status = status
      super(code.to_s)
    end
  end

  ID_FIELDS = %w[assignment_id expected_meal_id meal_id].freeze

  def call(menu_id:, assignments:)
    # The SQLite adapter starts this transaction in immediate mode before reading the schedule.
    Menu.transaction do
      menu = Menu.find_by(id: menu_id)
      raise Error.new(:menu_not_found, :not_found) unless menu

      validate_payload!(assignments)
      assignment_ids = assignments.pluck("assignment_id")
      scheduled = DailyMeal.where(day_id: menu.days.select(:id), id: assignment_ids).index_by(&:id)
      unless scheduled.size == assignment_ids.size
        raise Error.new(:assignment_not_found, :not_found)
      end

      slots = scheduled.values_at(*assignment_ids)
      current_meal_ids = slots.map(&:meal_id)
      unless current_meal_ids == assignments.pluck("expected_meal_id")
        raise Error.new(:stale_assignment, :conflict)
      end

      meal_ids = assignments.pluck("meal_id")
      validate_swap!(slots, current_meal_ids, meal_ids) if slots.size == 2
      meals = Meal.includes(:meal_types).where(id: meal_ids).index_by(&:id)
      changes = slots.zip(meals.values_at(*meal_ids))
      changes.each { |slot, meal| validate_destination!(slot, meal) }
      changes.each { |slot, meal| slot.update!(meal: meal) }

      Menu.with_recipe_details.find(menu.id)
    end
  end

  private

  def validate_payload!(assignments)
    raise Error.new(:invalid_payload) unless assignments.is_a?(Array) && assignments.size.in?(1..2)

    valid_entries = assignments.all? do |entry|
      entry.is_a?(Hash) && ID_FIELDS.all? { |key| entry[key].is_a?(Integer) && entry[key].positive? }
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
