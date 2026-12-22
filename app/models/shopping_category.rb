# Fixed grocery departments. Labels belong to the client's translation catalogs.
module ShoppingCategory
  CODES = %w[produce meat deli dairy_eggs bakery_tortillas pantry frozen uncategorized].freeze

  def self.catalog
    CODES.each_with_index.map { |code, position| { code: code, position: position } }
  end

  # Shopping lines or items in list order: their ingredient's category position,
  # then its English name ignoring case and accents, then its id.
  def self.sort_lines(lines)
    lines.sort_by do |line|
      ingredient = line.ingredient
      [CODES.index(ingredient.shopping_category), ingredient.normalized_name_en, ingredient.id]
    end
  end
end
