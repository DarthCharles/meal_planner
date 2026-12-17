# The closed code sets that responses return, each declared once as a named
# TypeScript union for `typelize`. Values come from the constants that own them.
module CodeTypes
  def self.union(name, values) = { type: :string, enum: values, enum_type_name: name }.freeze

  UNIT = union("UnitCode", Unit::CODES)
  UNIT_DIMENSION = union("UnitDimension", Unit::BASE_CODES.keys)
  BASE_UNIT = union("BaseUnitCode", Unit::BASE_CODES.values)
  # Shopping amounts use base units, switching to kg and l from 1000.
  SHOPPING_UNIT = union("ShoppingUnitCode",
    Unit::CODES & [*Unit::BASE_CODES.values, *ShoppingListCalculator::LARGER_UNITS.values])
  MEAL_TYPE = union("MealTypeCode", MealType::CODES)
  WEEKDAY = union("WeekdayName", Weekday::NAMES)
  SHOPPING_CATEGORY = union("ShoppingCategoryCode", ShoppingCategory::CODES)
  BUY_BY = union("BuyBy", Ingredient::BUY_BY)
  PACKAGE_NAME = union("PackageName", Ingredient::PACKAGE_NAMES)
  PACKAGE_SIZE_UNIT = union("PackageSizeUnit", Ingredient::PACKAGE_SIZE_UNITS)
  LINE_STATUS = union("ShoppingLineStatus", ShoppingListItem::STATUSES)
  MISSING_EQUIVALENCE = union("MissingEquivalence", IngredientMeasure::EQUIVALENCES)
  MEMBERSHIP_ROLE = union("MembershipRole", Membership::ROLES)
  MEMBERSHIP_STATUS = union("MembershipStatus", Membership::STATUSES)

  def self.nullable(code) = code.merge(nullable: true)

  def self.list(code) = code.merge(multi: true)
end
