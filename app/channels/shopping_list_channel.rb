class ShoppingListChannel < ApplicationCable::Channel
  def subscribed
    menu_id = params[:menu_id]
    return reject unless ApplicationRecord.uuid?(menu_id) && Menu.exists?(menu_id)

    stream_for menu_id
  end

  def self.broadcast_change(menu_id)
    broadcast_to(menu_id, type: "shopping_list_changed", menu_id: menu_id)
  rescue StandardError => error
    Rails.logger.error("Shopping list broadcast failed for menu #{menu_id}: #{error.class}: #{error.message}")
  end
end
