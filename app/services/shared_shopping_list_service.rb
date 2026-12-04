class SharedShoppingListService
  class Error < StandardError
    attr_reader :code

    def initialize(code)
      @code = code
      super(code.to_s)
    end
  end

  WRITE_RETRY_DELAYS = [0.01, 0.05].freeze

  def read(menu_id:)
    # Load the menu, list, and items in one SELECT, including when the list is absent or empty.
    menu = Menu.eager_load(shopping_list: :items).where(id: menu_id).to_a.first
    raise Error.new(:shopping_menu_not_found) unless menu

    list_json(menu.shopping_list) if menu.shopping_list
  end

  def start(menu_id:)
    with_write_retry { start_transaction(menu_id) }
  end

  def check(menu_id:, item_id:, checked:)
    with_write_retry do
      ShoppingList.transaction(requires_new: true) do |transaction|
        menu = find_menu!(menu_id)
        list = menu.shopping_list || raise(Error.new(:shopping_list_not_found))
        item = list.items.find_by(id: item_id) || raise(Error.new(:shopping_item_not_found))
        if checked != item.checked_at.present?
          item.update!(checked_at: checked ? Time.current : nil)
          transaction.after_commit { ShoppingListChannel.broadcast_change(menu.id) }
        end
        item_json(item)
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
        snapshot = MenuShoppingListService.new.call(menu: menu)
        list = menu.create_shopping_list!(snapshot.slice(:from, :to, :people_count, :meals_without_ingredients))
        list.items.create!(snapshot.fetch(:items).map { |item| item.slice(*ShoppingListItem::PURCHASE_FIELDS) })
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
    Menu.find_by(id: id) || raise(Error.new(:shopping_menu_not_found))
  end

  def with_write_retry
    attempt = 0
    begin
      # SQLite starts Rails write transactions in immediate mode. Retry only after
      # rollback, with fresh reads of the menu and its checklist.
      ShoppingList.uncached { yield }
    rescue ActiveRecord::StatementInvalid => error
      raise unless error.cause.is_a?(SQLite3::BusyException)
      raise Error.new(:shopping_list_busy) if attempt == WRITE_RETRY_DELAYS.length

      sleep WRITE_RETRY_DELAYS.fetch(attempt)
      attempt += 1
      retry
    end
  end

  def list_json(list)
    items = list.items.sort_by do |item|
      ShoppingCategory.item_sort_key(item.shopping_category, item.name, item.ingredient_id)
    end
    {
      id: list.id, menu_id: list.menu_id, from: list.from, to: list.to, people_count: list.people_count,
      categories: ShoppingCategory.catalog, items: items.map { |item| item_json(item) },
      meals_without_ingredients: list.meals_without_ingredients
    }
  end

  def item_json(item)
    fields = item.slice(*ShoppingListItem::PURCHASE_FIELDS)
    fields.delete("presentation") if item.presentation.nil?
    fields.merge("id" => item.id, "checked_at" => item.checked_at&.utc)
  end
end
