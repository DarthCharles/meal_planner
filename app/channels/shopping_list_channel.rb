class ShoppingListChannel < ApplicationCable::Channel
  def subscribed
    stream_for Menu.find_uuid!(params[:menu_id]).id
  rescue ApplicationError
    reject
  end

  # The shared list started, changed, or was deleted.
  def self.broadcast_change(menu_id) = broadcast(menu_id, "shopping_list_changed")

  # The menu's slots or people count changed, so its list may be stale.
  def self.broadcast_menu_changed(menu_id) = broadcast(menu_id, "menu_changed")

  # A failed broadcast is logged; the change it reports is already committed.
  def self.broadcast(menu_id, type)
    broadcast_to(menu_id, type: type, menu_id: menu_id)
  rescue StandardError => error
    Rails.logger.error("Shopping list broadcast failed for menu #{menu_id}: #{error.class}: #{error.message}")
  end
  private_class_method :broadcast
end
