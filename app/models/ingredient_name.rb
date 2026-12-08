# Identity rules for names: the one home of how names are cleaned and compared.
# Ingredients and meals both use it (D37, D38).
module IngredientName
  # Trims and collapses inner whitespace; keeps the name as entered otherwise.
  def self.clean(name) = name.to_s.squish

  # Folds accents, case, and whitespace: "  Atún " and "atun" compare equal, and
  # sorting by the result follows Spanish dictionary order closely enough.
  def self.normalize(name) = clean(name).unicode_normalize(:nfd).gsub(/\p{Mn}/, "").downcase
end
