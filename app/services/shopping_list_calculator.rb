require "digest"

# Computes a menu's shopping lines from its slots, recipes, and buying fields.
# Sums are exact rationals; rounding happens once, on output.
class ShoppingListCalculator
  DISPLAY_PLACES = 3
  MINIMUM_DISPLAY = BigDecimal("0.001")
  LARGER_UNITS = { "g" => "kg", "ml" => "l" }.freeze
  WHOLE_UNITS = %w[piece package].freeze

  attr_reader :menu

  def initialize(household:, menu_id:)
    @menu = household.menus.with_shopping_rows.find_uuid!(menu_id)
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

  # Changes whenever the lines or the people count would change.
  def digest
    Digest::SHA256.hexdigest(JSON.generate([@menu.people_count, lines.sort_by { |line| line[:ingredient_id] }]))
  end

  private

  def entries
    entries = {}
    @menu.slots.sort_by { |slot| [slot.weekday, slot.meal_type] }.each do |slot|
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
  # packages round up after rounding to display precision; grams and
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
end
