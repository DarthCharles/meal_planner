# Meal types in the order a day lists them. Labels belong to the client.
module MealType
  CODES = %w[breakfast lunch dinner].freeze

  def self.position(code) = CODES.index(code)

  def self.sort(codes) = codes.sort_by { |code| position(code) }

  def self.catalog = CODES.each_with_index.map { |code, position| { code: code, position: position } }
end
