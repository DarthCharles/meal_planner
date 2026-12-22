require "test_helper"

class SettingsControllerTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  test "reads and updates the household's default people count" do
    get "/api/settings", as: :json
    assert_response :ok
    assert_equal({ "data" => { "default_people_count" => 1 } }, response.parsed_body)

    patch "/api/settings", params: { default_people_count: 2 }, as: :json
    assert_response :ok
    assert_equal({ "data" => { "default_people_count" => 2 } }, response.parsed_body)
    assert_equal 2, household.setting.reload.default_people_count

    patch "/api/settings", params: {}, as: :json
    assert_response :ok
    assert_equal 2, household.setting.reload.default_people_count
  end

  test "rejects a count outside 1 to 100 without changing it" do
    [0, 101, 1.5, nil, "two"].each do |invalid|
      patch "/api/settings", params: { default_people_count: invalid }, as: :json
      assert_equal 422, response.status, invalid.inspect
      assert response.parsed_body.dig("error", "fields", "default_people_count").present?, invalid.inspect
      assert_equal 1, household.setting.reload.default_people_count
    end
  end
end
