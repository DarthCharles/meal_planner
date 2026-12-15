# frozen_string_literal: true

# A meal save as one whole document: the meal's fields, its meal types,
# preferred weekdays, and recipe rows. `validate` checks everything and
# returns every field error before `save!` writes anything. An omitted
# optional field takes its empty value: `null` text, no preferred days, no
# rows.
class MealForm
  MEAL_FIELDS = %i[name instructions recipe_url servings].freeze

  attr_reader :meal, :rows

  def initialize(household:, meal:, attributes:)
    @household = household
    @meal = meal
    @attributes = attributes
  end

  # Field key => list of `{code, ...details}`; empty when the save may proceed.
  def validate
    @fields = {}
    @meal.assign_attributes(MEAL_FIELDS.index_with { |field| @attributes[field] })
    @meal.validate
    @fields.merge!(ApplicationError.from_errors(@meal.errors).fields) if @meal.errors.any?
    @meal_types = parse_meal_types
    @weekdays = parse_weekdays
    @rows = parse_rows
    @rows.each { |row| @fields.merge!(row.errors) }
    @fields
  end

  # Writes the validated document: the meal, its types and weekdays, new
  # ingredients, and rows replaced in array order.
  def save!
    begin
      @meal.save!
    rescue ActiveRecord::RecordNotUnique
      raise unless @meal.name_conflict?

      raise ApplicationError.from_errors(@meal.errors)
    end
    MealMealType.where(meal_id: @meal.id).delete_all
    @meal_types.each { |code| @meal.meal_meal_types.create!(meal_type: code) }
    MealPreferredWeekday.where(meal_id: @meal.id).delete_all
    @weekdays.each { |weekday| @meal.meal_preferred_weekdays.create!(weekday: weekday) }
    @rows.select(&:creates_ingredient).each { |row| save_ingredient!(row) }
    MealIngredient.where(meal_id: @meal.id).delete_all
    @rows.each do |row|
      @meal.meal_ingredients.create!(ingredient: row.ingredient, quantity: row.quantity, unit: row.unit,
        note: row.note, position: row.index)
    end
  end

  private

  def save_ingredient!(row)
    row.ingredient.save!
  rescue ActiveRecord::RecordNotUnique
    raise unless row.ingredient.name_conflict?

    row.add_ingredient_errors(row.ingredient.errors)
    raise ApplicationError.validation_failed(row.errors)
  end

  def add(field, code) = (@fields[field.to_s] ||= []) << { code: code.to_s }

  # At least one known code, in catalog order.
  def parse_meal_types
    codes = @attributes[:meal_types]
    unless codes.is_a?(Array) && codes.any?
      add(:meal_types, :blank)
      return []
    end

    codes = codes.map { |code| code.is_a?(String) ? code.strip.downcase : code }.uniq
    return MealType.sort(codes) if codes.all? { |code| MealType::CODES.include?(code) }

    add(:meal_types, :inclusion)
    []
  end

  # Weekday names, Monday first; none and all seven both mean any day and are
  # stored as none.
  def parse_weekdays
    names = @attributes.fetch(:preferred_days, [])
    numbers = names.map { |name| Weekday.number_of(name) } if names.is_a?(Array)
    unless numbers&.all?
      add(:preferred_days, :invalid)
      return []
    end

    numbers = numbers.uniq.sort
    numbers.size == Weekday::NUMBERS.size ? [] : numbers
  end

  def parse_rows
    attributes = @attributes.fetch(:ingredients, [])
    unless attributes.is_a?(Array)
      add(:ingredients, :invalid)
      return []
    end

    rows = attributes.each_with_index.map { |row, index| IngredientRow.new(index, row) }
    resolve_ingredients(rows)
    rows
  end

  # A row's id selects a catalog ingredient. A name matches one by
  # IngredientName.normalize; otherwise the first row with that name builds a
  # new ingredient, bought by the dimension of its unit, that later rows with
  # the name share. The meal save never changes an existing ingredient.
  def resolve_ingredients(rows)
    ids = rows.map(&:ingredient_id).select { |id| ApplicationRecord.uuid?(id) }
    by_id = @household.ingredients.where(id: ids).index_by(&:id)
    by_name = @household.ingredients.where(normalized_name: rows.filter_map(&:normalized_name)).index_by(&:normalized_name)
    rows.each do |row|
      if row.ingredient_id
        row.ingredient = by_id[row.ingredient_id]
        row.add(:ingredient_id, :not_found) unless row.ingredient
      elsif row.normalized_name
        row.ingredient = by_name[row.normalized_name] ||= new_ingredient(row)
      end
      # `package` counts the ingredient's packages, so it needs a package size.
      row.add(:unit, :package_size_unknown) if row.unit == "package" && row.ingredient && row.ingredient.package_size.nil?
    end
  end

  def new_ingredient(row)
    row.creates_ingredient = true
    category = row.shopping_category.nil? ? {} : { shopping_category: row.shopping_category }
    ingredient = @household.ingredients.build(name: row.name, **category)
    # Without a usable unit there is no buy_by; the row already reports the unit.
    return ingredient unless row.unit_valid? && row.unit != "package"

    ingredient.buy_by = Ingredient.buy_by_for_unit(row.unit)
    row.add_ingredient_errors(ingredient.errors) unless ingredient.valid?
    ingredient
  end
end
