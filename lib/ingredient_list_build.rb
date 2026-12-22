# frozen_string_literal: true

require "csv"

# Builds the food list from its hand-curated source and the USDA FoodData
# Central files, so that no weight or calorie value is typed by hand. A weight
# comes from the USDA portion that the source names by record and label; calories
# from the record's energy in kcal per 100 g. Nothing is written while there is
# a problem, and every problem is reported at once.
class IngredientListBuild
  Error = Class.new(StandardError)

  DOWNLOADS = "https://fdc.nal.usda.gov/download-datasets"
  SR_LEGACY = "FoodData_Central_sr_legacy_food_csv_2018-04"
  SURVEY = "FoodData_Central_survey_food_csv_2024-10-31"
  # Energy in kcal. SR Legacy's food_nutrient.csv names it by nutrient.csv's id;
  # the survey (FNDDS) file names it by its nutrient_nbr. The kJ rows are never
  # read.
  KCAL = { SR_LEGACY => "1008", SURVEY => "208" }.freeze
  FILES = %w[food_portion.csv food_nutrient.csv].freeze
  # Portions a cup weight may be published in, as how many make one cup.
  PER_CUP = { "cup" => 1, "tbsp" => 16, "tablespoon" => 16, "tsp" => 48, "teaspoon" => 48, "fl" => 8 }.freeze
  # Foods a cook counts as USDA's half: a "chicken breast" or a fish fillet is
  # one side. Every other fraction (half a grapefruit) is scaled up to the whole.
  PIECE_AS_PUBLISHED = %w[chicken_breast salmon halibut].freeze
  COPIED = %w[code group es en synonyms_es synonyms_en shopping_category].freeze
  COLUMNS = [*COPIED, "grams_per_cup", "cup_source", "grams_per_piece", "piece_source",
             "kcal_per_100g", "nutrition_fdc_id", "note"].freeze

  def initialize(source:, usda:, output:)
    @source = source.to_s
    @usda = usda.to_s
    @output = output.to_s
  end

  # Writes the list and returns a summary of what it holds.
  def call
    check_datasets
    @errors = []
    rows = CSV.read(@source, headers: true, encoding: "UTF-8").map { |row| row.to_h.transform_values(&:to_s) }
    check_names(rows)
    foods = build(rows)
    raise Error, ["#{@errors.size} problem(s):", *@errors].join("\n") if @errors.any?

    write(foods)
    summary(foods)
  end

  private

  def check_datasets
    return if KCAL.keys.product(FILES).all? { |dataset, file| File.file?(File.join(@usda, dataset, file)) }

    raise Error, "The USDA files are missing from #{@usda}. Download the CSV files of SR Legacy " \
      "(April 2018) and FNDDS (October 2024) from #{DOWNLOADS} and unzip them there, so that " \
      "it holds #{SR_LEGACY}/ and #{SURVEY}/. USDA_DIR=path names another folder."
  end

  # Codes and each language's names are unique; a synonym may be shared, so that
  # searching an ambiguous word lists every food it can mean.
  def check_names(rows)
    codes = {}
    names = { "es" => {}, "en" => {} }
    rows.each.with_index(2) do |row, line|
      code = row["code"]
      @errors << "line #{line}: code #{code.inspect} is not snake_case" unless code.match?(/\A[a-z0-9]+(_[a-z0-9]+)*\z/)
      @errors << "line #{line}: code #{code.inspect} repeats" if codes.key?(code)
      codes[code] = true
      check_category(row)
      names.each { |language, taken| check_name(row, language, taken) }
      check_synonyms(row)
    end
  end

  # A listed food always has a store section.
  def check_category(row)
    category = row["shopping_category"]
    return if category != "uncategorized" && ShoppingCategory::CODES.include?(category)

    @errors << "#{row["code"]}: shopping_category #{category.inspect} is not allowed"
  end

  def check_name(row, language, taken)
    code, name = row.values_at("code", language)
    return @errors << "#{code}: missing its #{language} name" if name.empty?

    owner = (taken[IngredientName.normalize(name)] ||= code)
    @errors << "#{code}: #{language} name #{name.inspect} also names #{owner}" if owner != code
  end

  # A food's own Spanish and English names may be the same word, but a synonym
  # that repeats one of its names or synonyms adds nothing.
  def check_synonyms(row)
    seen = row.values_at("es", "en").to_set { |name| IngredientName.normalize(name) }
    row.values_at("synonyms_es", "synonyms_en").flat_map { |list| list.split(";") }.each do |synonym|
      next if synonym.empty? || seen.add?(IngredientName.normalize(synonym))

      @errors << "#{row["code"]}: synonym #{synonym.inspect} repeats a name or synonym of the same food"
    end
  end

  def build(rows)
    portions = load_portions(wanted(rows, "cup_fdc_id", "piece_fdc_id"))
    energy = load_energy(wanted(rows, "nutrition_fdc_id"))

    rows.map do |row|
      food = row.slice(*COPIED, "note")
      food["grams_per_cup"], food["cup_source"] = weight(row, "cup", portions)
      food["grams_per_piece"], food["piece_source"] = weight(row, "piece", portions)
      food["kcal_per_100g"], food["nutrition_fdc_id"] = calories(row, energy)
      food
    end
  end

  def wanted(rows, *columns)
    rows.flat_map { |row| row.values_at(*columns) }.reject(&:empty?).to_set
  end

  # The wanted records' rows of one file in each dataset. The files are large,
  # so they are read a row at a time.
  def each_usda_row(file, wanted)
    KCAL.each_key do |dataset|
      CSV.foreach(File.join(@usda, dataset, file), headers: true, encoding: "UTF-8") do |row|
        yield dataset, row if wanted.include?(row["fdc_id"])
      end
    end
  end

  # { [fdc_id, portion label] => gram weights }. SR Legacy splits a label into an
  # amount and a modifier; the survey file publishes it whole.
  def load_portions(wanted)
    portions = Hash.new { |hash, key| hash[key] = [] }
    each_usda_row("food_portion.csv", wanted) do |dataset, row|
      label = dataset == SR_LEGACY ? "#{decimal(Float(row["amount"]))} #{row["modifier"]}" : row["portion_description"].to_s
      portions[[row["fdc_id"], label.strip]] << Float(row["gram_weight"])
    end
    portions
  end

  # { fdc_id => kcal values per 100 g }
  def load_energy(wanted)
    energy = Hash.new { |hash, key| hash[key] = [] }
    each_usda_row("food_nutrient.csv", wanted) do |dataset, row|
      energy[row["fdc_id"]] << Float(row["amount"]) if row["nutrient_id"] == KCAL[dataset]
    end
    energy
  end

  # The grams in one cup or piece and where they come from; nil when the source
  # names no portion.
  def weight(row, kind, portions)
    fdc_id, label = row.values_at("#{kind}_fdc_id", "#{kind}_portion")
    return if fdc_id.empty? && label.empty?

    found = portions.fetch([fdc_id, label], [])
    if found.size != 1
      @errors << "#{row["code"]}: #{kind} portion #{fdc_id}:#{label.inspect} matches #{found.size} rows"
      return
    end

    amount, measure = label.match(/\A([\d.]+) ([a-z]+)/i)&.captures
    if amount.nil? || (kind == "cup" && !PER_CUP.key?(measure))
      @errors << "#{row["code"]}: #{kind} portion #{label.inspect} cannot be read"
      return
    end

    # A portion of several pieces, spoons, or part of a cup is scaled to one.
    amount = kind == "piece" && PIECE_AS_PUBLISHED.include?(row["code"]) ? 1 : amount.to_f
    grams = found.first / amount * (kind == "cup" ? PER_CUP[measure] : 1)
    [rounded(grams), "FDC #{fdc_id}: #{label} = #{decimal(found.first)} g"]
  end

  def calories(row, energy)
    fdc_id = row["nutrition_fdc_id"]
    return if fdc_id.empty?

    found = energy.fetch(fdc_id, [])
    return [rounded(found.first), fdc_id] if found.size == 1

    @errors << "#{row["code"]}: nutrition record #{fdc_id} has #{found.size} kcal values"
    nil
  end

  # Up to six significant digits, without trailing zeros.
  def decimal(number) = format("%g", number)

  # To one decimal. `format` rounds the float's exact value, unlike Float#round.
  def rounded(number) = decimal(format("%.1f", number).to_f)

  # An empty value is left unquoted.
  def write(foods)
    content = CSV.generate do |csv|
      csv << COLUMNS
      foods.each { |food| csv << food.values_at(*COLUMNS).map { |value| value unless value.to_s.empty? } }
    end
    File.write(@output, content, encoding: "UTF-8")
  end

  def summary(foods)
    cup, piece = %w[grams_per_cup grams_per_piece].map { |column| foods.count { |food| food[column] } }
    both = foods.count { |food| food["grams_per_cup"] && food["grams_per_piece"] }
    [
      "#{File.basename(@output)}: #{foods.size} foods",
      "cup weight #{cup}, piece weight #{piece}, both #{both}, neither #{foods.size - cup - piece + both}",
      "calories #{foods.count { |food| food["kcal_per_100g"] }}",
      *%w[group shopping_category].map do |column|
        "#{column}: #{foods.map { |food| food[column] }.tally.map { |key, count| "#{key} #{count}" }.join(", ")}"
      end
    ].join("\n")
  end
end
