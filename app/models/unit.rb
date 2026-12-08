# Recipe units. Rows store the code; labels belong to the client's translation
# catalogs. `package` means one of the ingredient's packages, so its size comes
# from the ingredient rather than from a factor.
module Unit
  Definition = Data.define(:code, :dimension, :factor) do
    def package? = dimension == "package"

    # The base unit of the dimension: g, ml, piece, or package.
    def base_code = BASE_CODES.fetch(dimension)
  end

  BASE_CODES = { "mass" => "g", "volume" => "ml", "count" => "piece", "package" => "package" }.freeze
  DEFINITIONS = [
    ["g", "mass", 1], ["kg", "mass", 1000], ["ml", "volume", 1], ["l", "volume", 1000],
    ["teaspoon", "volume", 5], ["tablespoon", "volume", 15], ["cup", "volume", 240],
    ["piece", "count", 1], ["package", "package", 1]
  ].to_h { |code, dimension, factor| [code, Definition.new(code:, dimension:, factor: Rational(factor))] }.freeze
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
