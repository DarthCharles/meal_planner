# Raises ApplicationError for a missing menu, list, or item. A database still
# locked after the retries raises the original ActiveRecord::StatementInvalid.
class SharedShoppingListService
  WRITE_RETRY_DELAYS = [0.01, 0.05].freeze

  def read(menu_id:)
    # Load the menu, list, and items in one SELECT, including when the list is absent or empty.
    menu = Menu.eager_load(shopping_list: :items).where(id: menu_id).to_a.first
    raise ApplicationError.not_found(:menu_not_found) unless menu

    list_json(menu.shopping_list) if menu.shopping_list
  end

  def start(menu_id:)
    with_write_retry { start_transaction(menu_id) }
  end

  def check(menu_id:, item_id:, checked:)
    with_write_retry do
      ShoppingList.transaction(requires_new: true) do |transaction|
        menu = find_menu!(menu_id)
        list = menu.shopping_list || raise(ApplicationError.not_found(:shopping_list_not_found))
        item = list.items.find_by(id: item_id) || raise(ApplicationError.not_found(:shopping_list_item_not_found))
        if checked != item.checked?
          # Checking records what was bought: the amount to buy at that moment.
          item.update!(checked ? { checked_at: Time.current, checked_quantity: item.quantity, checked_unit: item.unit }
            : { checked_at: nil, checked_quantity: nil, checked_unit: nil })
          list.update!(version: list.version + 1)
          transaction.after_commit { ShoppingListChannel.broadcast_change(menu.id) }
        end
        item.as_json
      end
    end
  end

  private

  def start_transaction(menu_id)
    ShoppingList.transaction(requires_new: true) do |transaction|
      menu = find_menu!(menu_id)
      list = menu.shopping_list
      if list
        [list_json(list), false]
      else
        calculator = ShoppingListCalculator.new(menu)
        list = menu.create_shopping_list!(people_count: menu.people_count, version: 1,
          meals_without_ingredients: calculator.meals_without_ingredients, source_digest: calculator.digest)
        list.items.create!(calculator.lines.map { |line| line.slice(*ShoppingListItem::LINE_FIELDS) })
        transaction.after_commit { ShoppingListChannel.broadcast_change(menu.id) }
        [list_json(list), true]
      end
    end
  rescue ActiveRecord::RecordNotUnique
    winner = read(menu_id: menu_id)
    raise unless winner

    [winner, false]
  end

  def find_menu!(id)
    Menu.find_by(id: id) || raise(ApplicationError.not_found(:menu_not_found))
  end

  def with_write_retry
    attempt = 0
    begin
      # SQLite starts Rails write transactions in immediate mode. Retry only after
      # rollback, with fresh reads of the menu and its checklist.
      ShoppingList.uncached { yield }
    rescue ActiveRecord::StatementInvalid => error
      raise unless error.cause.is_a?(SQLite3::BusyException)
      raise if attempt == WRITE_RETRY_DELAYS.length

      sleep WRITE_RETRY_DELAYS.fetch(attempt)
      attempt += 1
      retry
    end
  end

  def list_json(list)
    items = list.items.sort_by do |item|
      ShoppingCategory.item_sort_key(item.shopping_category, item.name, item.ingredient_id)
    end
    meals = Meal.where(id: list.meals_without_ingredients).pluck(:id, :name).to_h
    {
      id: list.id, menu_id: list.menu_id, week_start: list.menu.week_start, week_end: list.menu.week.end_date,
      people_count: list.people_count, version: list.version,
      categories: ShoppingCategory.catalog, items: items.map(&:as_json),
      meals_without_ingredients: list.meals_without_ingredients.filter_map { |id| meals[id] && { id: id, name: meals[id] } }
    }
  end
end
