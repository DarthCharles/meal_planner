# The shopping list preview and the stored shared list. Both share the menu
# header, the category catalog, and the item order: category position, then
# name ignoring case and accents.
class ShoppingListSerializer
  # Calculator lines for the menu, nothing saved.
  def self.preview(calculator)
    menu = calculator.menu
    meal_names = menu.slots.to_h { |slot| [slot.meal.id, slot.meal.name] }
    {
      **header(menu, menu.people_count),
      categories: ShoppingCategory.catalog,
      items: sorted(calculator.lines).map { |line| ShoppingLineSerializer.call(line) },
      meals_without_ingredients: meals(calculator.meals_without_ingredients, meal_names)
    }
  end

  # A ShoppingListService::Result: the stored list and whether it is stale.
  def self.call(result)
    list = result.list
    meal_names = Meal.where(id: list.meals_without_ingredients).pluck(:id, :name).to_h
    {
      id: list.id,
      **header(list.menu, list.people_count),
      version: list.version,
      stale: result.stale,
      categories: ShoppingCategory.catalog,
      items: sorted(list.items).map { |item| item(item) },
      meals_without_ingredients: meals(list.meals_without_ingredients, meal_names)
    }
  end

  def self.item(item)
    {
      id: item.id,
      **ShoppingLineSerializer.call(item),
      in_menu: item.in_menu,
      checked_at: item.checked_at&.utc,
      checked_quantity: Quantity.decimal_text(item.checked_quantity),
      checked_unit: item.checked_unit
    }
  end

  def self.header(menu, people_count)
    { menu_id: menu.id, week_start: menu.week_start, week_end: menu.week.end_date, people_count: people_count }
  end

  # Lines and items both answer `[]` with a field name.
  def self.sorted(lines)
    lines.sort_by { |line| ShoppingCategory.item_sort_key(line[:shopping_category], line[:name], line[:ingredient_id]) }
  end

  # Meals deleted since the list was saved are left out.
  def self.meals(ids, names)
    ids.filter_map { |id| names[id] && { id: id, name: names[id] } }
  end

  private_class_method :header, :sorted, :meals
end
