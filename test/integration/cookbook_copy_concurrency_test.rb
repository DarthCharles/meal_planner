require "test_helper"

# Checks cookbook copies against competing writes on separate database sessions.
class CookbookCopyConcurrencyTest < ActionDispatch::IntegrationTest
  include AuthenticatedRequests
  include CookbookIngredients
  include PostgreSQLConcurrency

  self.use_transactional_tests = false

  teardown do
    stop_database_workers
    purge_test_household(@household)
    Ingredient.where(id: @ingredient_ids).delete_all if @ingredient_ids
  end

  test "the second POST waits then skips the copy committed by the first" do
    recipe = Cookbook::RECIPES.first
    food_codes = recipe.fetch(:ingredients).pluck(:food).uniq
    @ingredient_ids = load_cookbook_ingredients([recipe]).map(&:id)
    assert_equal food_codes.size, @ingredient_ids.size
    path = "/api/cookbook/copies"
    code = recipe.fetch(:code)
    headers = @default_headers.dup
    worker = nil
    created_id = nil

    household.with_write_lock do
      post path, params: { codes: [code], locale: "es" }, as: :json
      assert_response :created
      created_id = response.parsed_body.dig("data", "created").sole.fetch("id")
      worker, pid = on_separate_connection do
        session = ActionDispatch::Integration::Session.new(Rails.application)
        session.post(path, params: { codes: [code], locale: "en" }, as: :json, headers: headers)
        [session.response.status, session.response.parsed_body.fetch("data")]
      end
      assert_waiting_for_lock(worker, pid, "FOR NO KEY UPDATE")
    end

    assert_equal [201, { "created" => [], "skipped" => [{ "code" => code, "meal_id" => created_id }] }], worker_result(worker)
    assert_equal [created_id], household.meals.active.where(cookbook_code: code).ids
  end

  test "a waiting copy scales to the default count committed by the writer holding the lock" do
    recipe = Cookbook::RECIPES.first
    @ingredient_ids = load_cookbook_ingredients([recipe]).map(&:id)
    headers = @default_headers.dup
    worker = nil

    household.with_write_lock do
      household.setting.update!(default_people_count: 3)
      worker, pid = on_separate_connection do
        session = ActionDispatch::Integration::Session.new(Rails.application)
        session.post("/api/cookbook/copies", params: { codes: [recipe.fetch(:code)], locale: "es" }, as: :json, headers: headers)
        [session.response.status, session.response.parsed_body.dig("data", "created", 0)]
      end
      assert_waiting_for_lock(worker, pid, "FOR NO KEY UPDATE")
    end

    status, meal = worker_result(worker)
    assert_equal 201, status
    assert_equal 3, meal.fetch("servings")
    assert_equal "6", meal.fetch("ingredients").first.fetch("quantity")
  end
end
