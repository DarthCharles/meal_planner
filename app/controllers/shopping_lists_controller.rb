# The menu's shared shopping list (D29, D34). Reads carry an ETag of the
# list's version and stale flag, so a matching If-None-Match returns 304.
class ShoppingListsController < ApplicationController
  def show
    no_store
    result = service.read(menu_id: params[:menu_id])
    return render(json: { data: nil }) unless result

    etag = etag_for(result)
    if request.if_none_match_etags.any? { |tag| tag.delete_prefix("W/") == etag }
      response.headers["ETag"] = etag
      return head(:not_modified)
    end

    render_list(result, etag: etag)
  end

  def create
    result, created = service.start(menu_id: params[:menu_id])
    render_list(result, status: created ? :created : :ok)
  end

  def refresh
    render_list(service.refresh(menu_id: params[:menu_id]))
  end

  private

  def service
    ShoppingListService.new
  end

  # A quoted entity tag such as "3" or "3-stale": `stale` can change while the
  # version does not.
  def etag_for(result)
    %("#{result.list.version}#{'-stale' if result.stale}")
  end

  def render_list(result, status: :ok, etag: etag_for(result))
    response.headers["ETag"] = etag
    render json: { data: ShoppingListSerializer.call(result) }, status: status
  end
end
