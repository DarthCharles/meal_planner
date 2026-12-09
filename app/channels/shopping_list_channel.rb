class ShoppingListChannel < ApplicationCable::Channel
  def subscribed
    stream_for Menu.find_uuid!(params[:menu_id]).id
  rescue ApplicationError
    reject
  end

  # The list started or was refreshed; clients read it again (D34).
  def self.broadcast_list_changed(menu_id, version) = broadcast(menu_id, "list_changed", version: version)

  # One item's check changed. A client whose version is one behind applies
  # the item; any other client reads the list again.
  def self.broadcast_item_changed(menu_id, version, item)
    broadcast(menu_id, "item_changed", version: version, item: item)
  end

  # The menu was regenerated or a slot changed, so its list may be stale.
  def self.broadcast_menu_changed(menu_id) = broadcast(menu_id, "menu_changed")

  # A failed broadcast is logged; the change it reports is already committed.
  def self.broadcast(menu_id, type, **data)
    broadcast_to(menu_id, type: type, menu_id: menu_id, **data)
  rescue StandardError => error
    Rails.logger.error("Shopping list broadcast failed for menu #{menu_id}: #{error.class}: #{error.message}")
  end
  private_class_method :broadcast
end
