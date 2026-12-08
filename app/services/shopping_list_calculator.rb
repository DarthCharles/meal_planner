require "digest"

# Computes a menu's shopping lines from its slots, recipes, and buying fields.
# Sums are exact rationals; rounding happens once, on output.
class ShoppingListCalculator
  DISPLAY_PLACES = 3
  MINIMUM_DISPLAY = BigDecimal("0.001")
  LARGER_UNITS = { "g" => "kg", "ml" => "l" }.freeze
  WHOLE_UNITS = %w[piece package].freeze

  attr_reader :menu

  def initialize(menu)
    @menu = Menu.preload(slots: { meal: { meal_ingredients: :ingredient } }).find(menu.id)
  end

  # One line per ingredient, in no particular order.
  def lines
    @lines ||= entries.map { |entry| line(entry) }
  end

  # Ids of the menu's meals without ingredient rows, by name.
  def meals_without_ingredients
    @menu.slots.map(&:meal).uniq.select { |meal| meal.meal_ingredients.empty? }
      .sort_by { |meal| [meal.normalized_name, meal.id] }.map(&:id)
  end

  # Changes whenever the lines or the people count would change (D29).
  def digest
    Digest::SHA256.hexdigest(JSON.generate([@menu.people_count, lines.sort_by { |line| line[:ingredient_id] }]))
  end

  def preview_json
    meals = @menu.slots.map(&:meal).index_by(&:id)
    {
      menu_id: @menu.id,
      week_start: @menu.week_start,
      week_end: @menu.week.end_date,
      people_count: @menu.people_count,
      categories: ShoppingCategory.catalog,
      items: lines.sort_by { |line| ShoppingCategory.item_sort_key(*line.values_at(:shopping_category, :name, :ingredient_id)) }
        .map { |line| line.merge(quantity: text(line[:quantity]), needed_quantity: text(line[:needed_quantity])) },
      meals_without_ingredients: meals_without_ingredients.map { |id| { id: id, name: meals.fetch(id).name } }
    }
  end

  private

  def entries
    entries = {}
    @menu.slots.each do |slot|
      meal = slot.meal
      scale = Rational(@menu.people_count, meal.servings)
      meal.meal_ingredients.each do |row|
        next if row.ingredient.omit_from_shopping_list

        entry = entries[row.ingredient_id] ||= { ingredient: row.ingredient, amounts: Hash.new(0), meal_ids: [] }
        entry[:amounts][row.unit] += row.quantity * scale
        entry[:meal_ids] |= [meal.id]
      end
    end
    entries.values
  end

  def line(entry)
    ingredient = entry[:ingredient]
    measure = IngredientMeasure.new(ingredient)
    total = nil
    approximate = false
    leftovers = []
    missing = nil
    entry[:amounts].each do |unit, amount|
      result = measure.convert(amount, unit)
      if result.is_a?(IngredientMeasure::Missing)
        leftovers << { quantity: Quantity.decimal_text(display(amount)), unit: unit }
        missing ||= result.equivalence
      else
        total = (total || 0) + result.amount
        approximate ||= result.approximate
      end
    end
    quantity, unit, needed_quantity = amounts(total, measure.base_unit)
    {
      ingredient_id: ingredient.id,
      name: ingredient.name,
      shopping_category: ingredient.shopping_category,
      quantity: quantity,
      unit: unit,
      package_name: unit == "package" ? ingredient.package_name : nil,
      needed_quantity: needed_quantity,
      needed_unit: needed_quantity && unit,
      leftovers: leftovers.sort_by { |leftover| Unit::CODES.index(leftover[:unit]) },
      status: if leftovers.any? then "partial" elsif approximate then "approximate" else "calculated" end,
      missing_equivalence: missing,
      meal_ids: entry[:meal_ids]
    }
  end

  # Returns [amount to buy, its unit, amount needed] as decimals. Pieces and
  # packages round up after rounding to display precision (D15); grams and
  # millilitres switch to kg and l from 1000.
  def amounts(total, base_unit)
    return [nil, nil, nil] if total.nil?

    if WHOLE_UNITS.include?(base_unit)
      needed = display(total)
      return [BigDecimal(needed.ceil), base_unit, needed]
    end

    unit = base_unit
    if total >= 1000
      total /= 1000
      unit = LARGER_UNITS.fetch(base_unit)
    end
    needed = display(total)
    [needed, unit, needed]
  end

  def display(amount) = [Quantity.decimal(amount, DISPLAY_PLACES), MINIMUM_DISPLAY].max

  def text(value) = Quantity.decimal_text(value)
end
