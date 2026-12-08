require "test_helper"

class LocalizationTest < ActionDispatch::IntegrationTest
  test "negotiates regional tags and quality weights with an English fallback" do
    {
      "es-MX, en;q=0.5" => ["es", "Ingrediente no encontrado"],
      "es;q=0.3, en-US;q=0.9" => ["en", "Ingredient not found"],
      "fr, es;q=0" => ["en", "Ingredient not found"],
      "es;q=invalid" => ["en", "Ingredient not found"]
    }.each do |header, (locale, message)|
      delete "/ingredients/0", headers: { "Accept-Language" => header }, as: :json
      assert_response :not_found
      assert_equal message, response.parsed_body.fetch("errors")
      assert_equal locale, response.headers["Content-Language"]
      assert_includes response.headers["Vary"], "Accept-Language"
    end

    delete "/ingredients/0", as: :json
    assert_equal "Ingredient not found", response.parsed_body.fetch("errors")
    assert_equal :en, I18n.locale
  end

  test "Spanish validation keeps field keys and has a message for every code" do
    headers = { "Accept-Language" => "es" }
    post "/meals", params: { servings: 1, name: "", meal_types: ["brunch"] }, headers: headers, as: :json
    assert_response :unprocessable_content
    assert_equal ["no puede estar en blanco"], response.parsed_body.dig("errors", "name")
    assert_equal ["contiene un tipo de comida desconocido"], response.parsed_body.dig("errors", "meal_types")

    post "/meals", params: { servings: 1, name: "Sopa", meal_types: ["lunch"], preferred_days: ["lunes"] }, headers: headers, as: :json
    assert_equal ["debe ser una lista de nombres de días de la semana"], response.parsed_body.dig("errors", "preferred_days")

    egg = create_ingredient("Huevo", buy_by: "piece")
    [{ ingredient_id: egg.id, quantity: 0, unit: "piece" }, { ingredient_id: egg.id, quantity: 1, unit: "package" },
      { name: "Nuevo", quantity: 1, unit: "package" }, { ingredient_id: egg.id, quantity: 1, unit: "can" }].each do |row|
      post "/meals", params: { servings: 1, meal_types: ["lunch"], name: "Sopa", ingredients: [row] }, headers: headers, as: :json
      assert_response :unprocessable_content
      assert response.parsed_body.dig("errors", "ingredients").present?
      assert_not response.body.include?("Translation missing"), row.inspect
    end

    menu = create_menu
    patch "/menus/#{menu.id}", params: { people_count: 0 }, headers: headers, as: :json
    assert_not response.body.include?("Translation missing")
  end

  test "Spanish requests keep user content and codes unchanged" do
    post "/meals", params: { servings: 1, name: "My oats", instructions: "Con canela", meal_types: ["breakfast"],
      preferred_days: ["monday"] }, headers: { "Accept-Language" => "es" }, as: :json
    assert_response :ok
    assert_equal ["My oats", "Con canela", ["monday"], ["breakfast"]],
      response.parsed_body.fetch("data").values_at("name", "instructions", "preferred_days", "meal_types")
  end

  test "generation failures are translated and keep saved menus" do
    menu = create_menu(MenuGenerationService.next_week.start)
    post "/menus/generate", headers: { "Accept-Language" => "es" }, as: :json
    assert_response :unprocessable_content
    assert_equal "No se puede completar el menú. Cada horario del día necesita una receta diferente y compatible.",
      response.parsed_body.fetch("errors")
    assert Menu.exists?(menu.id)
  end
end
