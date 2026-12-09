# Converts recipe amounts of one ingredient to the base unit of its buy_by: g for
# weight, ml for volume, piece, or packages. Within a dimension it uses the unit
# catalog; between mass and volume, grams_per_ml; between mass and pieces,
# grams_per_piece; to and from packages, the package size.
class IngredientMeasure
  BASE_UNIT_OF_BUY_BY = { "weight" => "g", "volume" => "ml", "piece" => "piece", "package" => "package" }.freeze
  DIMENSION_OF_BASE_UNIT = { "g" => "mass", "ml" => "volume", "piece" => "count", "package" => "package" }.freeze

  # `amount` is in the target base unit; `approximate` is true when an
  # equivalence (grams_per_piece or grams_per_ml) took part.
  Converted = Data.define(:amount, :approximate)
  # `equivalence` names the field that would let the amount convert, one of
  # EQUIVALENCES.
  Missing = Data.define(:equivalence)
  EQUIVALENCES = %w[grams_per_piece grams_per_ml package_size].freeze

  def initialize(ingredient)
    @ingredient = ingredient
  end

  def base_unit = BASE_UNIT_OF_BUY_BY.fetch(@ingredient.buy_by)

  # Converts an amount in a recipe unit code. Returns Converted or Missing.
  def convert(amount, unit_code)
    unit = Unit.fetch(unit_code)
    target = DIMENSION_OF_BASE_UNIT.fetch(base_unit)
    if unit.package?
      return Converted.new(amount: amount, approximate: false) if target == "package"
      return Missing.new(equivalence: "package_size") unless package_size

      amount *= package_size
      source = package_dimension
    else
      amount *= unit.factor
      source = unit.dimension
    end
    return bridge(amount, source, target) unless target == "package"
    return Missing.new(equivalence: "package_size") unless package_size

    result = bridge(amount, source, package_dimension)
    return result if result.is_a?(Missing)

    Converted.new(amount: result.amount / package_size, approximate: result.approximate)
  end

  private

  def package_size = @ingredient.package_size&.to_r

  def package_dimension = DIMENSION_OF_BASE_UNIT.fetch(@ingredient.package_size_unit)

  def bridge(amount, source, target)
    return Converted.new(amount: amount, approximate: false) if source == target

    grams = to_grams(amount, source)
    return grams if grams.is_a?(Missing)

    result = from_grams(grams, target)
    result.is_a?(Missing) ? result : Converted.new(amount: result, approximate: true)
  end

  def to_grams(amount, dimension)
    case dimension
    when "mass" then amount
    when "volume" then grams_per_ml ? amount * grams_per_ml : Missing.new(equivalence: "grams_per_ml")
    when "count" then grams_per_piece ? amount * grams_per_piece : Missing.new(equivalence: "grams_per_piece")
    end
  end

  def from_grams(grams, dimension)
    case dimension
    when "mass" then grams
    when "volume" then grams_per_ml ? grams / grams_per_ml : Missing.new(equivalence: "grams_per_ml")
    when "count" then grams_per_piece ? grams / grams_per_piece : Missing.new(equivalence: "grams_per_piece")
    end
  end

  def grams_per_ml = @ingredient.grams_per_ml&.to_r

  def grams_per_piece = @ingredient.grams_per_piece&.to_r
end
