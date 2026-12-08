# Saves a meal with its meal types, preferred weekdays, and recipe rows in one
# transaction. Omitted fields keep their saved values. Raises
# ActiveRecord::RecordInvalid with the errors on the meal.
class MealSaveService
  MEAL_FIELDS = %i[name instructions recipe_url servings].freeze

  def initialize(meal, attributes)
    @meal = meal
    @attributes = attributes
  end

  def call
    Meal.transaction do
      @meal.assign_attributes(@attributes.slice(*MEAL_FIELDS))
      @meal.validate
      meal_types = requested_meal_types
      weekdays = requested_weekdays
      raise ActiveRecord::RecordInvalid.new(@meal) if @meal.errors.any?

      @meal.save!
      replace_meal_types(meal_types) if meal_types
      replace_weekdays(weekdays) if weekdays
      replace_ingredients if @attributes.key?(:ingredients)
    end
    @meal
  rescue ActiveRecord::RecordInvalid => error
    @meal.errors.add(:ingredients, error.record.errors.full_messages.to_sentence) unless error.record == @meal
    raise ActiveRecord::RecordInvalid.new(@meal)
  end

  private

  # A meal keeps at least one meal type (D8); omitting the field keeps the saved ones.
  def requested_meal_types
    unless @attributes.key?(:meal_types)
      @meal.errors.add(:meal_types, :blank) if @meal.new_record?
      return
    end

    codes = @attributes[:meal_types]
    unless codes.is_a?(Array) && codes.any?
      @meal.errors.add(:meal_types, :blank)
      return
    end

    codes = codes.map { |code| code.is_a?(String) ? code.strip.downcase : code }.uniq
    return MealType.sort(codes) if codes.all? { |code| MealType::CODES.include?(code) }

    @meal.errors.add(:meal_types, :unknown_meal_type)
    nil
  end

  # Weekday names; none and all seven both mean any day and are stored as none.
  def requested_weekdays
    return unless @attributes.key?(:preferred_days)

    names = @attributes[:preferred_days]
    numbers = names.map { |name| Weekday.number_of(name) } if names.is_a?(Array)
    unless numbers&.all?
      @meal.errors.add(:preferred_days, :invalid_weekdays)
      return
    end

    numbers = numbers.uniq.sort
    numbers.size == Weekday::NUMBERS.size ? [] : numbers
  end

  def replace_meal_types(codes)
    MealMealType.where(meal_id: @meal.id).delete_all
    codes.each { |code| @meal.meal_meal_types.create!(meal_type: code) }
    @meal.meal_meal_types.reset
  end

  def replace_weekdays(numbers)
    MealPreferredWeekday.where(meal_id: @meal.id).delete_all
    numbers.each { |weekday| @meal.meal_preferred_weekdays.create!(weekday: weekday) }
    @meal.meal_preferred_weekdays.reset
  end

  # Each row has exactly one of ingredient_id or name. A name matches an existing
  # ingredient by IngredientName.normalize; otherwise one new ingredient is
  # created per distinct name, bought by the dimension of the row's unit. The
  # meal save never changes buying fields. Position is the array index.
  def replace_ingredients
    rows = @attributes[:ingredients]
    invalid_ingredient(:invalid_array) unless rows.is_a?(Array) && rows.all? { |row| row.is_a?(Hash) }

    MealIngredient.where(meal_id: @meal.id).delete_all
    created = {}
    rows.each_with_index do |row, index|
      unit = Unit.normalize(row[:unit])
      invalid_ingredient(:unknown_unit) unless Unit::CODES.include?(unit)
      quantity = Quantity.parse(row[:quantity])
      invalid_ingredient(:invalid_quantity) unless quantity
      invalid_ingredient(:invalid) unless row[:note].nil? || row[:note].is_a?(String)

      @meal.meal_ingredients.create!(ingredient: row_ingredient(row, unit, created), quantity: quantity,
        unit: unit, note: row[:note], position: index)
    end
    @meal.meal_ingredients.reset
  end

  def row_ingredient(row, unit, created)
    id = row[:ingredient_id]
    name = row[:name]
    has_id = !id.nil?
    has_name = name.is_a?(String) && name.strip.present?
    invalid_ingredient(:invalid_identity) if has_id == has_name || !(name.nil? || name.is_a?(String))
    return Ingredient.find_by(id: id) || invalid_ingredient(:unknown_ingredient) if has_id

    normalized = IngredientName.normalize(name)
    created[normalized] ||= Ingredient.find_by(normalized_name: normalized) || begin
      # A new ingredient has no package size yet, so a row cannot count its packages.
      invalid_ingredient(:package_size_unknown) if unit == "package"
      category = row[:shopping_category]
      Ingredient.create!(name: name, buy_by: Ingredient.buy_by_for_unit(unit),
        **(category.nil? ? {} : { shopping_category: category }))
    end
  end

  def invalid_ingredient(message)
    @meal.errors.add(:ingredients, message)
    raise ActiveRecord::RecordInvalid.new(@meal)
  end
end
