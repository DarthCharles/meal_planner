require "digest"

# Computes a menu's shopping lines from its slots, recipes, and the household's
# buying answers: one amount per ingredient, in what the household buys. Sums
# are exact rationals; rounding happens once, on output.
class ShoppingListCalculator
  DISPLAY_PLACES = 3
  MINIMUM_DISPLAY = BigDecimal("0.001")
  # Amounts bought by weight round up to this many grams, and show in kg from
  # a kilogram.
  WEIGHT_STEP = 50
  GRAMS_PER_KG = Unit.fetch("kg").factor

  # The fields a stored item keeps, with the ingredient that names and places it.
  Line = Data.define(:ingredient, *ShoppingListItem::LINE_FIELDS) do
    def fields = to_h.except(:ingredient)
  end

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

  # Changes whenever a stored field of the lines or the people count would
  # change. Names and sections are not stored, so they do not change it, and
  # neither does the order of a line's meals.
  def digest
    fields = lines.sort_by(&:ingredient_id).map { |line| line.fields.merge(meal_ids: line.meal_ids.sort) }
    Digest::SHA256.hexdigest(JSON.generate([@menu.people_count, fields]))
  end

  private

  def entries
    entries = {}
    @menu.slots.sort_by { |slot| [slot.weekday, slot.meal_type] }.each do |slot|
      meal = slot.meal
      scale = Rational(@menu.people_count, meal.servings)
      meal.meal_ingredients.each do |row|
        buying = @menu.household.buying_for(row.ingredient)
        next if buying.omit_from_shopping_list

        entry = entries[row.ingredient_id] ||= { ingredient: row.ingredient, buying: buying, amounts: Hash.new(0), meal_ids: [] }
        entry[:amounts][row.unit] += row.quantity * scale
        entry[:meal_ids] |= [meal.id]
      end
    end
    entries.values
  end

  def line(entry)
    ingredient, buying = entry.values_at(:ingredient, :buying)
    quantity, unit, approximate = amount_to_buy(ingredient, buying, entry[:amounts])
    Line.new(
      ingredient: ingredient,
      ingredient_id: ingredient.id,
      quantity: display(quantity),
      unit: unit,
      package_name: unit == "package" ? buying.package_name : nil,
      brand: buying.brand,
      approximate: approximate,
      meal_ids: entry[:meal_ids]
    )
  end

  # Returns [quantity, unit code, approximate] for the amounts by recipe unit.
  # Pieces and packages round up to whole ones.
  def amount_to_buy(ingredient, buying, amounts)
    measure = IngredientMeasure.new(ingredient, buying)
    return recipe_amount(measure, amounts) if buying.buy_by.nil?

    case buying.buy_by
    when "piece"
      count, approximate = total(measure, amounts, "count")
      [count.ceil, "piece", approximate]
    when "weight"
      grams, approximate = total(measure, amounts, "mass")
      grams = (grams / WEIGHT_STEP).ceil * WEIGHT_STEP
      grams < GRAMS_PER_KG ? [grams, "g", approximate] : [grams / GRAMS_PER_KG, "kg", approximate]
    when "package"
      contents, approximate = total(measure, amounts, measure.package_dimension)
      [(contents / measure.package_contents).ceil, "package", approximate]
    end
  end

  # The recipes' unit when they share one; otherwise grams if any row uses
  # weight, else millilitres. Not rounded up.
  def recipe_amount(measure, amounts)
    if amounts.size == 1
      unit, amount = amounts.first
      return [amount, unit, false]
    end

    dimension = amounts.keys.any? { |unit| Unit.fetch(unit).dimension == "mass" } ? "mass" : "volume"
    amount, approximate = total(measure, amounts, dimension)
    [amount, Unit::BASE_CODES.fetch(dimension), approximate]
  end

  # Returns [the sum in the base unit of `dimension`, approximate].
  def total(measure, amounts, dimension)
    converted = amounts.map { |unit, amount| measure.convert(amount, unit, to: dimension) }
    [converted.sum(&:amount), converted.any?(&:approximate)]
  end

  def display(amount) = [Quantity.decimal(amount, DISPLAY_PLACES), MINIMUM_DISPLAY].max
end
