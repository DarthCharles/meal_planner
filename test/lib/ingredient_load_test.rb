require "test_helper"
require Rails.root.join("lib/ingredient_load").to_s

class IngredientLoadTest < ActiveSupport::TestCase
  HEADER = "code,group,es,en,synonyms_es,synonyms_en,shopping_category,grams_per_cup,cup_source," \
    "grams_per_piece,piece_source,kcal_per_100g,nutrition_fdc_id,note\n"
  ONION = "onion,vegetables,Cebolla,Onion,Cebollas;Cebolla blanca,Onions,produce,160,x,110,x,40,1,\n"
  SALT = "salt,spices,Sal,Salt,,,pantry,292,x,,,0,2,\n"

  setup do
    @directory = Dir.mktmpdir
  end

  teardown do
    FileUtils.remove_entry(@directory)
  end

  test "adds the foods, and loading them again changes nothing" do
    assert_equal [2, 0, 0], load_foods(ONION, SALT).to_h.values
    onion = Ingredient.find_by!(code: "onion")
    assert_equal ["Cebolla", "Onion", ["Cebollas", "Cebolla blanca"], ["Onions"], "produce", 160, 110, 40],
      onion.values_at(:name_es, :name_en, :synonyms_es, :synonyms_en, :shopping_category, :grams_per_cup,
        :grams_per_piece, :kcal_per_100g)
    loaded = stored

    assert_equal [0, 0, 2], load_foods(ONION, SALT).to_h.values
    assert_equal loaded, stored
  end

  test "updates by code and keeps ids, additions, and household data" do
    load_foods(ONION, SALT)
    onion = Ingredient.find_by!(code: "onion")
    addition = create_ingredient("Cebolla de la huerta")
    answer = create_buying(onion, buy_by: "piece", grams_per_piece: 200)
    untouched = [addition.reload.attributes, answer.reload.attributes]

    assert_equal [0, 1, 1], load_foods(ONION.sub("produce,160", "pantry,150"), SALT).to_h.values

    assert_equal [onion.id, "pantry", 150], Ingredient.find_by!(code: "onion").values_at(:id, :shopping_category, :grams_per_cup)
    assert_equal untouched, [addition.reload.attributes, answer.reload.attributes]
  end

  test "lets foods trade names and a new food take a freed one" do
    load_foods(ONION, SALT)

    load_foods(ONION.sub("Cebolla,Onion", "Sal,Salt"), SALT.sub("Sal,Salt", "Cebolla,Onion"))
    assert_equal({ "onion" => "Sal", "salt" => "Cebolla" }, Ingredient.pluck(:code, :name_es).to_h)

    load_foods(ONION, SALT.sub("Sal,Salt", "Sal de mar,Sea salt"), SALT.sub("salt,", "table_salt,"))
    assert_equal ["sal", "sal de mar", "cebolla"].sort, Ingredient.pluck(:normalized_name_es).sort
  end

  test "writes nothing when a loaded code is missing or the file is invalid" do
    load_foods(ONION, SALT)
    loaded = stored
    pepper = "pepper,spices,Pimienta,Pepper,,,pantry,,,,,,3,\n"
    {
      [ONION, pepper] => /lacks codes already loaded: salt/,
      [ONION, SALT, pepper.sub("pantry", "seafood")] => /pepper: Shopping category/,
      [ONION, SALT, pepper.sub("pantry,", "pantry,heavy")] => /pepper: Grams per cup is not a number/,
      [ONION, SALT, pepper.sub("Pimienta", "SAL")] => /repeated normalized_name_es: sal/,
      [ONION, SALT, pepper.sub("pepper,", "salt,")] => /repeated code: salt/,
      [ONION, SALT, pepper.sub("pepper,", ",")] => /Code can't be blank/
    }.each do |rows, message|
      error = assert_raises(IngredientLoad::Error, rows.inspect) { load_foods(*rows) }
      assert_match message, error.message
      assert_equal loaded, stored
    end

    error = assert_raises(IngredientLoad::Error) { IngredientLoad.new(path: write("code,es\n")).call }
    assert_match(/lacks the columns/, error.message)
  end

  private

  def load_foods(*rows) = IngredientLoad.new(path: write(HEADER + rows.join)).call

  def write(content)
    File.join(@directory, "foods.csv").tap { |path| File.write(path, content) }
  end

  def stored = Ingredient.order(:id).map(&:attributes)
end
