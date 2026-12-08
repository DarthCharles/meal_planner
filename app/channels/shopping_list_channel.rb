class ShoppingListChannel < ApplicationCable::Channel
  def subscribed
    stream_for Menu.find_uuid!(params[:menu_id]).id
  rescue ApplicationError
    reject
  end

  def self.broadcast_change(menu_id)
    broadcast_to(menu_id, type: "shopping_list_changed", menu_id: menu_id)
  rescue StandardError => error
    Rails.logger.error("Shopping list broadcast failed for menu #{menu_id}: #{error.class}: #{error.message}")
  end
end
