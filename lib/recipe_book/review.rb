# frozen_string_literal: true

require "date"
require "digest"
require "json"

module RecipeBook
  # Reads an export and writes review.md, a list of the data that needs a
  # decision before the import, and a draft cleanup.json holding those
  # decisions. An existing cleanup.json is never overwritten.
  class Review
    REVIEW_FILE = "review.md"
    CLEANUP_FILE = "cleanup.json"
    WEEKDAYS = %w[Mon Tue Wed Thu Fri Sat Sun].freeze
    DIMENSION_OF_BUY_BY = { "weight" => "mass", "volume" => "volume", "piece" => "count", "package" => "package" }.freeze
    BUY_BY_OF_DIMENSION = DIMENSION_OF_BUY_BY.invert.freeze
    PLACEHOLDER_INSTRUCTIONS = 3 # characters, after trimming
    SHORT_INSTRUCTIONS = 60
    SPOONS_AND_CUPS = %w[teaspoon tablespoon cup].freeze
    OCCASIONAL_PURCHASE_WORDS = %w[aceite sal pimienta oregano comino canela vainilla consome].freeze

    CLEANUP_TEMPLATE = {
      "ingredients" => {
        "delete" => [], "merge" => {}, "rename" => {}, "category" => {},
        "buy_by" => {}, "equivalences" => {}, "omit_from_shopping_list" => []
      },
      "meals" => { "archive" => [], "rename" => {}, "clear_instructions" => [] },
      "rows" => { "delete" => [], "update" => {} },
      "menus" => { "exclude" => [] }
    }.freeze

    attr_reader :directory

    def initialize(directory:)
      @directory = directory.to_s
      @data = JSON.parse(File.read(File.join(directory, Export::EXPORT_FILE)))
      @units = @data["catalogs"]["units"].to_h { |unit| [unit["code"], unit] }
      @ingredients = @data["ingredients"].index_by { |ingredient| ingredient["key"] }
      @meals = @data["meals"].index_by { |meal| meal["key"] }
      @rows_by_ingredient = Hash.new { |hash, key| hash[key] = [] }
      @data["meals"].each { |meal| meal["rows"].each { |row| @rows_by_ingredient[row["ingredient"]] << [meal, row] } }
      @scheduled_meals = @data["menus"].flat_map { |menu| menu["slots"].map { |slot| slot["meal"] } }.tally
    end

    def review_path = File.join(directory, REVIEW_FILE)
    def cleanup_path = File.join(directory, CLEANUP_FILE)

    # Returns true when it wrote a new cleanup.json.
    def call
      sections = [
        near_duplicate_meals, instructions, meals_with_few_rows, unused_ingredients,
        uncategorized_ingredients, ingredient_families, duplicate_rows, conversions,
        unlikely_amounts, equivalences, occasional_purchases, menus, automatic_normalizations,
        people_count
      ]
      File.write(review_path, report(sections))
      return false if File.exist?(cleanup_path)

      File.write(cleanup_path, JSON.pretty_generate(draft_cleanup) + "\n")
      true
    end

    # The buy_by the import gives an ingredient (see the BE0 import rules).
    def planned_buy_by(ingredient)
      profile = ingredient["shopping_profile"]
      if profile
        return "package" if profile["mode"] == "package"
        return "piece" if profile["mode"] == "piece"

        return BUY_BY_OF_DIMENSION.fetch(unit_dimension(profile["shopping_unit"]))
      end

      units = @rows_by_ingredient[ingredient["key"]].map { |_meal, row| row["unit"] }
      return nil if units.empty?

      most_used = units.tally.max_by { |unit, count| [count, -units.index(unit)] }.first
      BUY_BY_OF_DIMENSION.fetch(unit_dimension(most_used))
    end

    # The equivalence a row lacks to reach buy_by, or nil when it converts.
    def missing_equivalence(ingredient, row_unit)
      target = DIMENSION_OF_BUY_BY.fetch(planned_buy_by(ingredient))
      source = unit_dimension(row_unit)
      edges = equivalence_edges(ingredient)
      # A package row needs the package contents even when bought by package.
      return "package contents" if source == "package" && edges["package"].empty?
      return nil if source == target

      reached = { source => true }
      frontier = [source]
      until frontier.empty?
        dimension = frontier.shift
        edges.fetch(dimension, []).each do |neighbor|
          return nil if neighbor == target
          next if reached[neighbor]

          reached[neighbor] = true
          frontier << neighbor
        end
      end
      contents = package_contents_dimension(ingredient)
      # With known package contents, the gap lies between the row and the contents.
      target = contents if target == "package" && contents
      source = contents if source == "package" && contents
      needed_equivalence(source, target)
    end

    private

    # --- sections: each returns [title, lines, preselected cleanup] ---

    def near_duplicate_meals
      pairs = []
      meals = @data["meals"]
      meals.combination(2).each do |a, b|
        reason =
          if fold(a["name"]) == fold(b["name"]) then "same name"
          elsif word_prefix?(fold(a["name"]), fold(b["name"])) then "one name starts the other"
          elsif a["description"].to_s.strip.length > PLACEHOLDER_INSTRUCTIONS && fold(a["description"]) == fold(b["description"])
            "identical instructions"
          end
        pairs << "- #{meal_ref(a)} and #{meal_ref(b)}: #{reason}" if reason
      end
      section("Near-duplicate meals", pairs, "Rename one, or archive one (`meals.rename`, `meals.archive`).")
    end

    def instructions
      placeholders, short = @data["meals"].partition { |meal| placeholder?(meal["description"]) }
      short = short.select { |meal| meal["description"].to_s.strip.length < SHORT_INSTRUCTIONS }
      lines = placeholders.map { |meal| "- #{meal_ref(meal)}: #{meal["description"].inspect} (pre-selected to import as null)" }
      lines += short.map { |meal| "- #{meal_ref(meal)}: #{meal["description"].inspect}" }
      section("Placeholder and short instructions", lines,
        "Pre-selected placeholders are in `meals.clear_instructions`; short ones import unchanged unless added there.")
    end

    def meals_with_few_rows
      lines = @data["meals"].select { |meal| meal["rows"].size <= 1 }
        .map { |meal| "- #{meal_ref(meal)}: #{meal["rows"].size} row#{"s" unless meal["rows"].size == 1}#{rows_text(meal)}" }
      section("Meals with no or one ingredient row", lines, "Complete them in the app after the import, or archive them.")
    end

    def unused_ingredients
      lines = unused.map do |ingredient|
        preselected = postman?(ingredient) ? " (pre-selected for deletion)" : ""
        details = ingredient["shopping_profile"] ? ", has a shopping profile" : ""
        "- #{ingredient_ref(ingredient)}#{details}#{preselected}"
      end
      section("Unused ingredients", lines, "Delete with `ingredients.delete`, or keep them in the catalog.")
    end

    def uncategorized_ingredients
      lines = @data["ingredients"].select { |i| i["shopping_category"] == "uncategorized" }.map do |ingredient|
        "- #{ingredient_ref(ingredient)}: #{use_count(ingredient)}"
      end
      section("Uncategorized ingredients", lines, "Set a category with `ingredients.category`.")
    end

    def ingredient_families
      ingredients = @data["ingredients"]
      lines = []
      ingredients.group_by { |i| fold(i["name"]).split.first }.each_value do |group|
        next if group.size < 2

        lines << "- Family: " + group.map { |i| "#{ingredient_ref(i)} (#{use_count(i)})" }.join(", ")
      end
      ingredients.combination(2).each do |a, b|
        x, y = fold(a["name"]), fold(b["name"])
        shorter = [x, y].min_by(&:length).length
        next if shorter < 5 || x.split.first == y.split.first

        allowed = shorter >= 10 ? 2 : 1
        lines << "- Possible misspelling: #{ingredient_ref(a)} / #{ingredient_ref(b)}" if levenshtein(x, y) <= allowed
      end
      section("Ingredient families and misspellings", lines,
        "Merge with `ingredients.merge` (source key → target key) or fix names with `ingredients.rename`. " \
        "Misspellings without a partner (for example a single \"Yogurth\") are not detected; scan the catalog in the appendix.")
    end

    def duplicate_rows
      lines = []
      @data["meals"].each do |meal|
        meal["rows"].group_by { |row| row["ingredient"] }.each do |ingredient_key, rows|
          next if rows.size < 2

          distinct = rows.map { |row| [row["unit"], blank_to_nil(row["note"])] }.uniq.size == rows.size
          warning = distinct ? "" : " — unit and note do not tell them apart (`duplicate_ingredient`)"
          lines << "- #{meal_ref(meal)}: #{@ingredients.fetch(ingredient_key)["name"]} × #{rows.size}: " +
            rows.map { |row| row_text(row) }.join("; ") + warning
        end
      end
      section("Same ingredient twice in a meal", lines, "Allowed (D44); delete or update rows with `rows.delete` / `rows.update` if they are mistakes.")
    end

    def conversions
      lines = []
      @data["ingredients"].each do |ingredient|
        next unless (buy_by = planned_buy_by(ingredient))

        @rows_by_ingredient[ingredient["key"]].each do |meal, row|
          missing = missing_equivalence(ingredient, row["unit"])
          next unless missing

          lines << "- #{ingredient_ref(ingredient)}, bought by #{buy_by}: #{row_text(row)} in #{meal_ref(meal)} needs #{missing}"
        end
      end
      section("Rows that cannot convert to the planned buy_by", lines,
        "Add the equivalence (`ingredients.equivalences`), change `ingredients.buy_by`, or fix the row (`rows.update`). " \
        "The appendix lists each ingredient's planned buy_by.")
    end

    def unlikely_amounts
      lines = []
      @data["meals"].each do |meal|
        meal["rows"].each do |row|
          reason = unlikely_amount(row)
          lines << "- #{meal_ref(meal)}: #{@ingredients.fetch(row["ingredient"])["name"]} #{row_text(row)} (#{reason})" if reason
        end
      end
      section("Unlikely amounts", lines, "Fix with `rows.update` {quantity, unit} when the amount is a mistake.")
    end

    def equivalences
      lines = []
      @data["ingredients"].each do |ingredient|
        ingredient["measurement_references"].each do |reference|
          value = BigDecimal(reference["quantity"]) / BigDecimal(reference["reference_quantity"])
          reason =
            case reference["kind"]
            when "piece_weight" then "#{value.round(3).to_s("F")} g per piece" if value < 5 || value > 3000
            when "density" then "#{value.round(3).to_s("F")} g per ml" if value < 0.3 || value > 2
            end
          lines << "- #{ingredient_ref(ingredient)}: #{reason}" if reason
        end
        profile = ingredient["shopping_profile"]
        if profile&.dig("mode") == "package" && profile["package_quantity"].nil?
          lines << "- #{ingredient_ref(ingredient)}: bought by #{profile["shopping_unit"]} with unknown contents"
        end
      end
      section("Suspicious or missing equivalences", lines, "Correct with `ingredients.equivalences`.")
    end

    def occasional_purchases
      lines = @data["ingredients"].select { |i| OCCASIONAL_PURCHASE_WORDS.include?(fold(i["name"]).split.first) }
        .map { |ingredient| "- #{ingredient_ref(ingredient)}: #{use_count(ingredient)}" }
      section("Ingredients bought now and then", lines,
        "Candidates by name only. List the ones that should start left out of the shopping list in `ingredients.omit_from_shopping_list` (D14).")
    end

    def menus
      lines = []
      excluded = excluded_menus
      @data["menus"].each do |menu|
        reasons = []
        reasons << "does not start on a Monday" unless monday?(menu["week_start"])
        reasons << "duplicates the week of #{menu_ref(menu_for_week(menu))}" if duplicate_week?(menu)
        if reasons.any?
          lines << "- #{menu_ref(menu)}: #{reasons.join(", ")} (pre-selected to exclude, D23)"
        end
      end
      @data["menus"].reject { |menu| excluded.include?(menu["key"]) }.each do |menu|
        menu["slots"].each do |slot|
          meal = @meals.fetch(slot["meal"])
          if slot["meal_type"] && !meal["meal_types"].include?(slot["meal_type"])
            lines << "- #{menu_ref(menu)} #{WEEKDAYS[slot["weekday"] - 1]} #{slot["meal_type"]}: #{meal_ref(meal)} is not tagged #{slot["meal_type"]} (kept, D27)"
          end
          if meal["preferred_weekdays"].any? && !meal["preferred_weekdays"].include?(slot["weekday"])
            lines << "- #{menu_ref(menu)} #{WEEKDAYS[slot["weekday"] - 1]} #{slot["meal_type"]}: #{meal_ref(meal)} outside its preferred days (kept, D6)"
          end
          lines << "- #{menu_ref(menu)} #{WEEKDAYS[slot["weekday"] - 1]}: #{meal_ref(meal)} has no meal type" unless slot["meal_type"]
        end
      end
      kept = @data["menus"].size - excluded.size
      section("Menus", lines, "#{kept} of #{@data["menus"].size} menus import. Slot findings are listed only; the import keeps them.")
    end

    def automatic_normalizations
      rows = @data["meals"].flat_map { |meal| meal["rows"] }
      fractions = rows.map { |row| row["quantity"] }.reject { |quantity| BigDecimal(quantity).frac.zero? }
      snapped = fractions.count { |quantity| Rational(quantity) != Rational(BigDecimal(quantity)).rationalize(Rational(1, 2000)) }
      lines = [
        "- Empty notes to null: #{rows.count { |row| row["note"] == "" }} (#{rows.count { |row| row["note"].nil? }} already null)",
        "- Empty recipe URLs to null: #{@data["meals"].count { |meal| meal["recipe_url"].to_s.strip.empty? }}",
        "- Fractional quantities stored as fractions: #{fractions.size} (#{snapped} rounded decimals snapped, such as 0.333333 → 1/3)",
        "- Recipe rows in jar, bag, can, bottle, or package to `package`: #{rows.count { |row| unit_dimension(row["unit"]) == "package" }}"
      ]
      section("Automatic normalizations", lines, "No decision needed.")
    end

    def people_count
      counts = included_menus.map { |menu| menu["people_count"] }
      lines = ["- People per menu, oldest first: #{counts.join(", ")}"]
      section("Default people count", lines, "Set `default_people_count` in cleanup.json; the import refuses null (D20).")
    end

    # --- cleanup draft ---

    def draft_cleanup
      cleanup = JSON.parse(JSON.generate(CLEANUP_TEMPLATE))
      cleanup["ingredients"]["delete"] = unused.select { |ingredient| postman?(ingredient) }.map { |i| i["key"] }
      cleanup["meals"]["clear_instructions"] = @data["meals"].select { |meal| placeholder?(meal["description"]) }.map { |m| m["key"] }
      cleanup["menus"]["exclude"] = excluded_menus
      {
        "export_sha256" => Digest::SHA256.file(File.join(directory, Export::EXPORT_FILE)).hexdigest,
        "default_people_count" => nil
      }.merge(cleanup)
    end

    # --- helpers ---

    def report(sections)
      out = +"# Recipe book review\n\n"
      out << "Export: `#{Export::EXPORT_FILE}`, exported #{@data["exported_at"]}. "
      out << "#{@data["meals"].size} meals, #{@data["ingredients"].size} ingredients, "
      out << "#{@data["meals"].sum { |meal| meal["rows"].size }} recipe rows, #{@data["menus"].size} menus, "
      out << "#{@data["shopping_lists"].size} shared shopping lists.\n\n"
      out << "Record decisions in `#{CLEANUP_FILE}`; keys such as `meal-5` refer to records in the export. "
      out << "The numbers in keys are the ids in the backup.\n"
      sections.each do |title, lines, advice|
        out << "\n## #{title} (#{lines.size})\n\n#{advice}\n\n"
        out << (lines.empty? ? "Nothing found.\n" : lines.join("\n") + "\n")
      end
      out << "\n## Appendix: ingredient catalog\n\n"
      @data["ingredients"].sort_by { |i| fold(i["name"]) }.each do |ingredient|
        out << "- #{ingredient_ref(ingredient)}: #{ingredient["shopping_category"]}, " \
          "buy_by #{planned_buy_by(ingredient) || "unknown (no rows)"}, #{use_count(ingredient)}\n"
      end
      out
    end

    def section(title, lines, advice) = [title, lines, advice]

    def unused
      @data["ingredients"].select { |ingredient| @rows_by_ingredient[ingredient["key"]].empty? }
    end

    def postman?(ingredient) = fold(ingredient["name"]).include?("postman")

    def placeholder?(text) = text.to_s.strip.length <= PLACEHOLDER_INSTRUCTIONS

    def excluded_menus
      @excluded_menus ||= @data["menus"].select { |menu| !monday?(menu["week_start"]) || duplicate_week?(menu) }.map { |m| m["key"] }
    end

    def included_menus
      @data["menus"].reject { |menu| excluded_menus.include?(menu["key"]) }.sort_by { |menu| menu["week_start"] }
    end

    # A later menu for a week that an earlier menu already holds.
    def duplicate_week?(menu)
      first = menu_for_week(menu)
      first["key"] != menu["key"]
    end

    def menu_for_week(menu)
      @data["menus"].find { |other| other["week_start"] == menu["week_start"] }
    end

    def monday?(date) = Date.iso8601(date).cwday == 1

    def unit_dimension(code) = @units.fetch(code)["dimension"]

    def equivalence_edges(ingredient)
      edges = Hash.new { |hash, key| hash[key] = [] }
      connect = ->(a, b) { edges[a] << b; edges[b] << a }
      kinds = ingredient["measurement_references"].map { |reference| reference["kind"] }
      connect.call("mass", "volume") if kinds.include?("density")
      connect.call("mass", "count") if kinds.include?("piece_weight")
      contents = package_contents_dimension(ingredient)
      connect.call("package", contents) if contents
      edges
    end

    def package_contents_dimension(ingredient)
      profile = ingredient["shopping_profile"]
      return nil unless profile&.dig("mode") == "package" && profile["package_quantity"] && profile["package_unit"]

      unit_dimension(profile["package_unit"])
    end

    def needed_equivalence(source, target)
      pair = [source, target].sort
      return "package contents" if pair.include?("package")

      { %w[mass volume] => "density (g per ml)", %w[count mass] => "piece weight",
        %w[count volume] => "piece weight and density" }.fetch(pair)
    end

    def unlikely_amount(row)
      quantity = BigDecimal(row["quantity"])
      unit = @units.fetch(row["unit"])
      case unit["dimension"]
      when "package" then "more than 10 packages" if quantity > 10
      when "count" then "more than 50 pieces" if quantity > 50
      else
        if SPOONS_AND_CUPS.include?(row["unit"])
          "more than 20 #{row["unit"]}s" if quantity > 20
        else
          amount = quantity * BigDecimal(unit["factor"])
          canonical = unit["dimension"] == "mass" ? "g" : "ml"
          if amount < 1 then "less than 1 #{canonical}"
          elsif amount > 5000 then "more than 5000 #{canonical}"
          end
        end
      end
    end

    def fold(text) = ActiveSupport::Inflector.transliterate(text.to_s).downcase.squish

    def word_prefix?(a, b)
      short, long = [a.split, b.split].sort_by(&:size)
      short.size < long.size && long.first(short.size) == short
    end

    def levenshtein(a, b)
      previous = (0..b.length).to_a
      a.each_char.with_index(1) do |char_a, i|
        current = [i]
        b.each_char.with_index(1) do |char_b, j|
          current << [previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (char_a == char_b ? 0 : 1)].min
        end
        previous = current
      end
      previous.last
    end

    def blank_to_nil(text) = text.to_s.strip.empty? ? nil : text

    def use_count(ingredient)
      meals = @rows_by_ingredient[ingredient["key"]].map { |meal, _row| meal["key"] }.uniq.size
      "used in #{meals} meal#{"s" unless meals == 1}"
    end

    def rows_text(meal)
      meal["rows"].empty? ? "" : " (#{meal["rows"].map { |row| "#{@ingredients.fetch(row["ingredient"])["name"]} #{row_text(row)}" }.join("; ")})"
    end

    def row_text(row)
      note = blank_to_nil(row["note"])
      "`#{row["key"]}` #{row["quantity"]} #{row["unit"]}#{note ? " (#{note})" : ""}"
    end

    def meal_ref(meal)
      scheduled = @scheduled_meals.fetch(meal["key"], 0)
      "#{meal["name"]} `#{meal["key"]}`#{scheduled.positive? ? " (#{scheduled} slot#{"s" unless scheduled == 1})" : ""}"
    end

    def ingredient_ref(ingredient) = "#{ingredient["name"]} `#{ingredient["key"]}`"

    def menu_ref(menu) = "Menu `#{menu["key"]}` (#{menu["week_start"]})"
  end
end
