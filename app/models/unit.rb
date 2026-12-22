# Recipe units. Rows store the code; labels belong to the client's translation
# catalogs. `package` means one of the packages the household buys, so its size
# comes from the household's buying answer rather than from a factor.
module Unit
  Definition = Data.define(:code, :dimension, :factor, :likely) do
    def package? = dimension == "package"

    # Amounts outside this range draw an `unlikely_amount` warning on meal save.
    def likely?(amount) = likely.cover?(amount)

    # The base unit of the dimension: g, ml, piece, or package.
    def base_code = BASE_CODES.fetch(dimension)
  end

  BASE_CODES = { "mass" => "g", "volume" => "ml", "count" => "piece", "package" => "package" }.freeze
  # Code, dimension, factor to the base unit, and the likely amount range:
  # 1 to 5000 g or ml, at most 20 spoons or cups, 50 pieces, or 10 packages.
  DEFINITIONS = [
    ["g", "mass", 1, 1, 5000], ["kg", "mass", 1000, "1/1000", 5],
    ["ml", "volume", 1, 1, 5000], ["l", "volume", 1000, "1/1000", 5],
    ["teaspoon", "volume", 5, nil, 20], ["tablespoon", "volume", 15, nil, 20], ["cup", "volume", 240, nil, 20],
    ["piece", "count", 1, nil, 50], ["package", "package", 1, nil, 10]
  ].to_h do |code, dimension, factor, low, high|
    [code, Definition.new(code:, dimension:, factor: Rational(factor), likely: (low&.to_r)..high.to_r)]
  end.freeze
  CODES = DEFINITIONS.keys.freeze

  def self.fetch(code) = DEFINITIONS.fetch(code)

  # Codes are matched trimmed and case-insensitively wherever the API accepts them.
  def self.normalize(code) = code.is_a?(String) ? code.strip.downcase : code

  def self.catalog
    DEFINITIONS.each_value.with_index.map do |unit, position|
      { code: unit.code, position: position, dimension: unit.dimension,
        base_unit: unit.base_code, factor: unit.package? ? nil : unit.factor.to_i }
    end
  end
end
