# Fixed grocery departments. Labels belong to the client's translation catalogs.
module ShoppingCategory
  CODES = %w[produce meat deli dairy_eggs bakery_tortillas pantry frozen uncategorized].freeze

  def self.catalog
    CODES.each_with_index.map { |code, position| { code: code, position: position } }
  end

  def self.item_sort_key(category, name, ingredient_id)
    [CODES.index(category), IngredientName.normalize(name), ingredient_id.to_s]
  end
end
