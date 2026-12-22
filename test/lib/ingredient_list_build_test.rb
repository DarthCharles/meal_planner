# frozen_string_literal: true

require "test_helper"
require "rake"
require Rails.root.join("lib/ingredient_list_build")

class IngredientListBuildTest < ActiveSupport::TestCase
  setup do
    @directory = Dir.mktmpdir
    @source = File.join(@directory, "foods_source.csv")
    @output = File.join(@directory, "foods.csv")
    @usda = File.join(@directory, "usda")
    @portions = Hash.new { |hash, key| hash[key] = [] }
    @nutrients = Hash.new { |hash, key| hash[key] = [] }
  end

  teardown { FileUtils.remove_entry(@directory) }

  test "scales spoons, fractions, and several pieces to one, keeping the published halves" do
    legacy_portion 1, "1", "tbsp", "10"
    legacy_portion 2, "1.0", "tsp", "2.1"
    legacy_portion 3, "0.5", "cup, sliced", "51.25"
    legacy_portion 3, "0.5", "fruit (3-3/4\" dia)", "123"
    legacy_portion 4, "10", "sprigs", "10"
    legacy_portion 5, "0.5", "breast, bone removed", "174"
    survey_portion 6, "1 fl oz", "30.5"
    survey_portion 6, "1 fillet", "150"
    build_files(
      food("butter", cup: [1, "1 tbsp"]),
      food("salt", cup: [2, "1 tsp"]),
      food("grapefruit", cup: [3, "0.5 cup, sliced"], piece: [3, "0.5 fruit (3-3/4\" dia)"]),
      food("parsley", piece: [4, "10 sprigs"]),
      food("chicken_breast", piece: [5, "0.5 breast, bone removed"]),
      food("milk", cup: [6, "1 fl oz"], piece: [6, "1 fillet"])
    )

    build

    weights = read_foods.to_h { |row| [row["code"], row.values_at("grams_per_cup", "grams_per_piece")] }
    assert_equal({ "butter" => ["160", nil], "salt" => ["100.8", nil], "grapefruit" => ["102.5", "246"],
                   "parsley" => [nil, "1"], "chicken_breast" => [nil, "174"], "milk" => ["244", "150"] }, weights)
    assert_equal "FDC 3: 0.5 cup, sliced = 51.25 g", read_foods[2]["cup_source"]
  end

  test "reads each dataset's kcal code and writes the list with empty values unquoted" do
    legacy_nutrient 1, "1062", "900"
    legacy_nutrient 1, "1008", "40.05"
    survey_nutrient 2, "1008", "900"
    survey_nutrient 2, "208", "247"
    build_files(
      food("onion", nutrition: 1, en: "Onion, raw", note: "1 \"medium\""),
      food("bread", nutrition: 2),
      food("water")
    )

    summary = build

    assert_equal <<~CSV, File.read(@output, encoding: "UTF-8")
      code,group,es,en,synonyms_es,synonyms_en,shopping_category,grams_per_cup,cup_source,grams_per_piece,piece_source,kcal_per_100g,nutrition_fdc_id,note
      onion,vegetables,onion es,"Onion, raw",,,produce,,,,,40,1,"1 ""medium\"""
      bread,vegetables,bread es,bread en,,,produce,,,,,247,2,
      water,vegetables,water es,water en,,,produce,,,,,,,
    CSV
    assert_equal ["foods.csv: 3 foods", "cup weight 0, piece weight 0, both 0, neither 3", "calories 2",
                  "group: vegetables 3", "shopping_category: produce 3"], summary.lines(chomp: true)
  end

  test "reports every problem at once and writes nothing" do
    legacy_portion 1, "1", "cup", "100"
    legacy_portion 1, "1", "cup", "120"
    legacy_portion 1, "1", "slice", "30"
    survey_portion 2, "Quantity not specified", "0"
    legacy_nutrient 3, "1062", "900"
    survey_nutrient 4, "208", "10"
    survey_nutrient 4, "208", "20"
    build_files(
      food("Bad-code"),
      food("lemon", es: "Limón"),
      food("lemon", es: "limon ", en: "Lime"),
      food("rice", shopping_category: "uncategorized", es: ""),
      food("flour", shopping_category: "aisle", synonyms_es: "Harina", synonyms_en: "harina;FLOUR EN"),
      food("oats", cup: [1, "1 cup"], piece: [1, "2 cup"]),
      food("bread", cup: [1, "1 slice"], piece: [2, "Quantity not specified"]),
      food("oil", nutrition: 3),
      food("jam", nutrition: 4)
    )

    error = assert_raises(IngredientListBuild::Error) { build }

    assert_equal <<~ERRORS.chomp, error.message
      13 problem(s):
      line 2: code "Bad-code" is not snake_case
      line 4: code "lemon" repeats
      rice: shopping_category "uncategorized" is not allowed
      rice: missing its es name
      flour: shopping_category "aisle" is not allowed
      flour: synonym "harina" repeats a name or synonym of the same food
      flour: synonym "FLOUR EN" repeats a name or synonym of the same food
      oats: cup portion 1:"1 cup" matches 2 rows
      oats: piece portion 1:"2 cup" matches 0 rows
      bread: cup portion "1 slice" cannot be read
      bread: piece portion "Quantity not specified" cannot be read
      oil: nutrition record 3 has 0 kcal values
      jam: nutrition record 4 has 2 kcal values
    ERRORS
    assert_not File.exist?(@output)
  end

  test "reports a name that another food already has, ignoring case and accents" do
    build_files(food("lemon", es: "Limón"), food("lime", es: "LIMON"))

    error = assert_raises(IngredientListBuild::Error) { build }

    assert_equal "1 problem(s):\nlime: es name \"LIMON\" also names lemon", error.message
  end

  test "ingredients:build says which USDA datasets to download when they are missing" do
    Rails.application.load_tasks unless Rake::Task.task_defined?("ingredients:build")
    task = Rake::Task["ingredients:build"]
    task.reenable
    previous = ENV["USDA_DIR"]
    ENV["USDA_DIR"] = @usda

    _, errors = capture_io { assert_raises(SystemExit) { task.invoke } }

    assert_includes errors, "The USDA files are missing from #{@usda}."
    assert_includes errors, "https://fdc.nal.usda.gov/download-datasets"
    assert_includes errors, "FoodData_Central_sr_legacy_food_csv_2018-04/"
    assert_includes errors, "FoodData_Central_survey_food_csv_2024-10-31/"
  ensure
    ENV["USDA_DIR"] = previous
  end

  private

  def build = IngredientListBuild.new(source: @source, usda: @usda, output: @output).call

  def read_foods = CSV.read(@output, headers: true, encoding: "UTF-8")

  def food(code, es: "#{code} es", en: "#{code} en", synonyms_es: nil, synonyms_en: nil,
           shopping_category: "produce", cup: nil, piece: nil, nutrition: nil, note: nil)
    [code, "vegetables", es, en, synonyms_es, synonyms_en, shopping_category,
     *(cup || [nil, nil]), *(piece || [nil, nil]), nutrition, note]
  end

  def legacy_portion(fdc_id, amount, modifier, grams)
    @portions[IngredientListBuild::SR_LEGACY] << [fdc_id, amount, "", modifier, grams]
  end

  def survey_portion(fdc_id, description, grams)
    @portions[IngredientListBuild::SURVEY] << [fdc_id, "", description, "10205", grams]
  end

  def legacy_nutrient(fdc_id, nutrient_id, amount)
    @nutrients[IngredientListBuild::SR_LEGACY] << [fdc_id, nutrient_id, amount]
  end

  def survey_nutrient(fdc_id, nutrient_id, amount)
    @nutrients[IngredientListBuild::SURVEY] << [fdc_id, nutrient_id, amount]
  end

  # The source and both datasets, each file holding the columns the build reads.
  def build_files(*foods)
    write_csv @source, %w[code group es en synonyms_es synonyms_en shopping_category cup_fdc_id cup_portion
                          piece_fdc_id piece_portion nutrition_fdc_id note], foods
    [IngredientListBuild::SR_LEGACY, IngredientListBuild::SURVEY].each do |dataset|
      folder = File.join(@usda, dataset)
      FileUtils.mkdir_p(folder)
      write_csv File.join(folder, "food_portion.csv"),
                %w[fdc_id amount portion_description modifier gram_weight], @portions[dataset]
      write_csv File.join(folder, "food_nutrient.csv"), %w[fdc_id nutrient_id amount], @nutrients[dataset]
    end
  end

  def write_csv(path, header, rows)
    CSV.open(path, "w", encoding: "UTF-8") { |csv| [header, *rows].each { |row| csv << row } }
  end
end
