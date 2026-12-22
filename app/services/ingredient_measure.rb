# Converts recipe amounts of one ingredient between weight, volume, and pieces,
# in their base units: g, ml, and piece. Volume meets weight through the weight
# of a cup, and pieces through the weight of a piece. Each weight is the first
# of the household's correction, the ingredient's own, and a guess. An amount in
# `package` is first what the household's package holds.
class IngredientMeasure
  CUP = Unit.fetch("cup")
  # A cup weighs as much as water, and a piece 100 g, until a weight is known.
  DEFAULT_GRAMS_PER_CUP = 240
  DEFAULT_GRAMS_PER_PIECE = 100

  # `amount` is in the base unit asked for; `approximate` is true when a piece
  # weight or cup weight took part.
  Converted = Data.define(:amount, :approximate)

  def initialize(ingredient, buying)
    @ingredient = ingredient
    @buying = buying
  end

  # Converts an amount in a recipe unit code to the base unit of `dimension`.
  def convert(amount, unit_code, to:)
    unit = Unit.fetch(unit_code)
    if unit.package?
      amount *= package_contents
      source = package_dimension
    else
      amount *= unit.factor
      source = unit.dimension
    end
    return Converted.new(amount: amount, approximate: false) if source == to

    Converted.new(amount: amount * grams_per(source) / grams_per(to), approximate: true)
  end

  # What one package holds, in the base unit of package_dimension.
  def package_contents = @buying.package_size.to_r * package_unit.factor

  def package_dimension = package_unit.dimension

  private

  def package_unit = Unit.fetch(@buying.package_size_unit)

  # The weight of one base unit of the dimension.
  def grams_per(dimension)
    case dimension
    when "mass" then 1
    when "volume" then (@buying.grams_per_cup || @ingredient.grams_per_cup || DEFAULT_GRAMS_PER_CUP).to_r / CUP.factor
    when "count" then (@buying.grams_per_piece || @ingredient.grams_per_piece || DEFAULT_GRAMS_PER_PIECE).to_r
    end
  end
end
