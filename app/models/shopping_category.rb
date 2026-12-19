# Fixed grocery departments. Labels belong to the client's translation catalogs.
module ShoppingCategory
  CODES = %w[produce meat deli dairy_eggs bakery_tortillas pantry frozen uncategorized].freeze

  def self.catalog
    CODES.each_with_index.map { |code, position| { code: code, position: position } }
  end

  # Shopping lines or items in list order: category position, then name
  # ignoring case and accents. Both answer `[]` with a field name.
  def self.sort_lines(lines)
    lines.sort_by do |line|
      [CODES.index(line[:shopping_category]), IngredientName.normalize(line[:name]), line[:ingredient_id].to_s, line[:id].to_s]
    end
  end
end
