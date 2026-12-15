# frozen_string_literal: true

# A menu's shared shopping list: a stored copy of the calculator
# lines that every device checks off. Each write is one short IMMEDIATE
# transaction that raises the list's `version` and broadcasts after commit;
# a database still locked past its busy timeout raises, and the controller
# answers 503 database_busy. Raises ApplicationError for a missing menu,
# list, or item.
class ShoppingListService
  # `stale`: the menu, its recipes, buying fields, or people count now give
  # other lines than the list holds.
  Result = Data.define(:list, :stale)
  Check = Data.define(:item, :version)

  # The menu's list, or nil before shopping starts. Reading never writes.
  def read(household:, menu_id:)
    menu = household.menus.with_shopping_list.find_uuid!(menu_id)
    menu.shopping_list && result(menu.shopping_list, ShoppingListCalculator.new(household: household, menu_id: menu.id))
  end

  # Returns [Result, created]: a new list at version 1 with one unchecked item
  # per line, or the existing list. Concurrent starts produce one list.
  def start(household:, menu_id:)
    ShoppingList.transaction(requires_new: true) do |transaction|
      menu = household.menus.with_shopping_list.find_uuid!(menu_id)
      calculator = ShoppingListCalculator.new(household: household, menu_id: menu.id)
      if menu.shopping_list
        [result(menu.shopping_list, calculator), false]
      else
        validate_references!(household: household, missing_meal_ids: calculator.meals_without_ingredients,
          lines: calculator.lines)
        list = menu.create_shopping_list!(people_count: menu.people_count, version: 1,
          meals_without_ingredients: calculator.meals_without_ingredients, source_digest: calculator.digest)
        list.items.create!(calculator.lines.map { |line| line.slice(*ShoppingListItem::LINE_FIELDS) })
        transaction.after_commit { ShoppingListChannel.broadcast_list_changed(menu.id, list.version) }
        [Result.new(list: list, stale: false), true]
      end
    end
  rescue ActiveRecord::RecordNotUnique
    [read(household: household, menu_id: menu_id) || raise, false]
  end

  # Brings a stale list up to date with the menu, keeping item ids and checks.
  # A line still present updates its item; a checked item whose amount to buy
  # grew past what was bought reopens and keeps the amount bought. An
  # item whose line is gone is deleted if unchecked, and kept with
  # `in_menu: false` if checked. New lines become unchecked items. A list that
  # is not stale is returned unchanged.
  def refresh(household:, menu_id:)
    ShoppingList.transaction(requires_new: true) do |transaction|
      menu = household.menus.with_shopping_list.find_uuid!(menu_id)
      list = menu.shopping_list || raise(ApplicationError.not_found(:shopping_list_not_found))
      calculator = ShoppingListCalculator.new(household: household, menu_id: menu.id)
      if stale?(list, calculator)
        ingredient_ids = calculator.lines.map { |line| line[:ingredient_id] }.to_set
        retained = list.items.select { |item| item.checked? && !ingredient_ids.include?(item.ingredient_id) }
        validate_references!(household: household, missing_meal_ids: calculator.meals_without_ingredients,
          lines: calculator.lines + retained)
        merge_lines(list, calculator.lines)
        list.update!(people_count: calculator.menu.people_count, version: list.version + 1,
          meals_without_ingredients: calculator.meals_without_ingredients, source_digest: calculator.digest,
          refreshed_at: Time.current)
        list.items.reload
        transaction.after_commit { ShoppingListChannel.broadcast_list_changed(menu.id, list.version) }
      end
      Result.new(list: list, stale: false)
    end
  end

  # Sets the item's check. Checking records the server time and the amount to
  # buy as the amount bought; unchecking clears them. Sending the current
  # state writes and broadcasts nothing.
  def check(household:, menu_id:, item_id:, checked:)
    ShoppingList.transaction(requires_new: true) do |transaction|
      menu = household.menus.find_uuid!(menu_id)
      list = menu.shopping_list || raise(ApplicationError.not_found(:shopping_list_not_found))
      item = list.items.find_uuid!(item_id)
      if checked != item.checked?
        item.update!(checked ? { checked_at: Time.current, checked_quantity: item.quantity, checked_unit: item.unit }
          : { checked_at: nil, checked_quantity: nil, checked_unit: nil })
        list.update!(version: list.version + 1)
        transaction.after_commit do
          ShoppingListChannel.broadcast_item_changed(menu.id, list.version, ShoppingListItemSerializer.call(item, household: household))
        end
      end
      Check.new(item: item, version: list.version)
    end
  end

  private

  # Check all references for the rows this write changes before saving any of them.
  def validate_references!(household:, missing_meal_ids:, lines:)
    meals = (missing_meal_ids + lines.flat_map { |line| line[:meal_ids] }).uniq
    unless meals.all? { |id| Meal.uuid?(id) } && household.meals.where(id: meals).count == meals.size
      raise "Shopping list references a meal outside its household"
    end

    ingredients = lines.filter_map { |line| line[:ingredient_id] }.uniq
    unless household.ingredients.where(id: ingredients).count == ingredients.size
      raise "Shopping list references an ingredient outside its household"
    end
  end

  def result(list, calculator) = Result.new(list: list, stale: stale?(list, calculator))

  # Meals without ingredients do not change the lines, so they are compared
  # on their own.
  def stale?(list, calculator)
    list.source_digest != calculator.digest || list.meals_without_ingredients != calculator.meals_without_ingredients
  end

  def merge_lines(list, lines)
    items = list.items.to_a
    by_ingredient = items.select(&:ingredient_id).index_by(&:ingredient_id)
    kept = []
    lines.each do |line|
      fields = line.slice(*ShoppingListItem::LINE_FIELDS)
      item = by_ingredient[line[:ingredient_id]]
      if item
        reopen = item.checked? && grew?(item, line)
        item.update!(**fields, in_menu: true, **(reopen ? { checked_at: nil } : {}))
        kept << item
      else
        list.items.create!(fields)
      end
    end
    (items - kept).each { |item| item.checked? ? item.update!(in_menu: false) : item.destroy! }
  end

  # Whether the amount to buy now exceeds the amount bought. Amounts in units
  # that do not compare, such as pieces against grams, count as grown; a line
  # with no amount to buy does not.
  def grew?(item, line)
    return false if line[:quantity].nil? || item.checked_quantity.nil?

    needed = Unit.fetch(line[:unit])
    bought = Unit.fetch(item.checked_unit)
    return true unless needed.dimension == bought.dimension

    line[:quantity].to_r * needed.factor > item.checked_quantity.to_r * bought.factor
  end
end
