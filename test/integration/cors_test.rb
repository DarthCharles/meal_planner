# frozen_string_literal: true

require "test_helper"

class CorsTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  test "CORS preflight permits the local React client" do
    process :options, "/meals", headers: {
      "Origin" => "http://127.0.0.1:5173",
      "Access-Control-Request-Method" => "PUT",
      "Access-Control-Request-Headers" => "authorization,content-type"
    }
    assert_response :success
    assert_equal "http://127.0.0.1:5173", response.headers["Access-Control-Allow-Origin"]
    assert_includes response.headers.fetch("Access-Control-Allow-Methods"), "PUT"
  end

  test "responses let the client read the shared list's ETag and refuse other origins" do
    menu = create_menu
    get "/menus/#{menu.id}/shopping_list", headers: { "Origin" => "http://localhost:5173" }
    assert_response :ok
    assert_equal "http://localhost:5173", response.headers["Access-Control-Allow-Origin"]
    assert_equal "ETag", response.headers["Access-Control-Expose-Headers"]

    get "/menus/#{menu.id}/shopping_list", headers: { "Origin" => "https://evil.example" }
    assert_nil response.headers["Access-Control-Allow-Origin"]
  end
end
