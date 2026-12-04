class ShoppingListChannel < ApplicationCable::Channel
  def subscribed
    menu_id = params[:menu_id]
    case menu_id
    when String
      return reject unless menu_id.match?(/\A[1-9][0-9]*\z/)

      menu_id = menu_id.to_i
    when Integer
      return reject unless menu_id.positive?
    else
      return reject
    end
    return reject unless Menu.exists?(menu_id)

    stream_for menu_id
  end

  def self.broadcast_change(menu_id)
    broadcast_to(menu_id, type: "shopping_list_changed", menu_id: menu_id)
  rescue StandardError => error
    Rails.logger.error("Shopping list broadcast failed for menu #{menu_id}: #{error.class}: #{error.message}")
  end
end
