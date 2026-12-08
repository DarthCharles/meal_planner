# frozen_string_literal: true

require "digest"
require "json"

module RecipeBook
  # Loads an export (recipe-book.json) into an empty database with the current
  # schema, applying the decisions in cleanup.json (D45). Everything runs in one
  # transaction; any problem aborts the import and leaves the database empty.
  #
  # Mapping from the exported data:
  # - shopping profile `bulk` → buy_by weight or volume by its unit; `piece` →
  #   piece; `package` → package, with the container as package_name and the
  #   contents converted to g, ml, or piece. Without a profile, buy_by follows
  #   the unit most of the ingredient's rows use.
  # - piece weight → grams_per_piece, density → grams_per_ml (quantity ÷
  #   reference quantity).
  # - recipe rows in jar, bag, can, bottle, or package → `package`; quantities
  #   → the simplest fraction within 1/2000 of the stored decimal.
  # - shared list items keep their checks, with the item's amount as the
  #   amount bought; the list's digest is empty, so it reads stale.
  class Import
    CLEANUP_FILE = Review::CLEANUP_FILE
    CONTAINER_UNITS = %w[jar bag can bottle package].freeze
    # Package contents units of the export → [base unit, factor].
    PACKAGE_SIZE_UNITS = { "g" => ["g", 1], "kg" => ["g", 1000], "ml" => ["ml", 1], "l" => ["ml", 1000],
      "piece" => ["piece", 1] }.freeze
    EQUIVALENCE_FIELDS = %w[grams_per_piece grams_per_ml package_name package_size package_size_unit].freeze
    FALLBACK_BUY_BY = "piece"
    # Model class names by table. Names, because rake loads this file before the models.
    TABLES = {
      "ingredients" => "Ingredient", "meals" => "Meal", "meal_meal_types" => "MealMealType",
      "meal_preferred_weekdays" => "MealPreferredWeekday", "meal_ingredients" => "MealIngredient", "menus" => "Menu",
      "menu_slots" => "MenuSlot", "shopping_lists" => "ShoppingList", "shopping_list_items" => "ShoppingListItem"
    }.freeze

    class Error < StandardError; end

    attr_reader :directory, :warnings, :expected

    def initialize(directory:, clock: Time)
      @directory = directory.to_s
      @clock = clock
      @warnings = []
    end

    def export_path = File.join(directory, Export::EXPORT_FILE)
    def cleanup_path = File.join(directory, CLEANUP_FILE)

    # Returns { table => count } for the imported database.
    def call
      load_files
      check_empty_database
      plan
      ActiveRecord::Base.transaction do
        import_ingredients
        import_meals
        import_menus
        import_shopping_lists
        HouseholdSetting.current.update!(default_people_count: @cleanup["default_people_count"])
        verify_counts
      end
    rescue ActiveRecord::RecordInvalid => error
      raise Error, "import failed: #{error.record.class.name} #{error.record.errors.map { |e| "#{e.attribute} #{e.type}" }.join(", ")}"
    rescue ActiveRecord::StatementInvalid => error
      raise Error, "import failed: #{error.message}"
    end

    private

    # --- input ---

    def load_files
      [export_path, cleanup_path].each { |path| raise Error, "#{path} is missing" unless File.exist?(path) }
      content = File.read(export_path)
      @data = JSON.parse(content)
      raise Error, "unexpected format in #{export_path}" unless @data["format"] == Export::FORMAT

      @cleanup = merge_template(JSON.parse(File.read(cleanup_path)))
      sha = Digest::SHA256.hexdigest(content)
      raise Error, "#{CLEANUP_FILE} was written for another export (export_sha256 differs)" unless @cleanup["export_sha256"] == sha
      raise Error, "set default_people_count in #{CLEANUP_FILE}" if @cleanup["default_people_count"].nil?

      @units = @data["catalogs"]["units"].to_h { |unit| [unit["code"], unit] }
    end

    def merge_template(cleanup)
      template = Review::CLEANUP_TEMPLATE.deep_dup
      template["ingredients"]["create"] = {}
      template.each do |section, defaults|
        given = cleanup.fetch(section, {})
        raise Error, "#{CLEANUP_FILE}: #{section} must be an object" unless given.is_a?(Hash)

        unknown = given.keys - defaults.keys
        raise Error, "#{CLEANUP_FILE}: unknown keys in #{section}: #{unknown.join(", ")}" if unknown.any?

        cleanup[section] = defaults.merge(given)
      end
      cleanup
    end

    def check_empty_database
      filled = TABLES.select { |_table, model| model.constantize.exists? }.keys
      raise Error, "the database is not empty (#{filled.join(", ")}); run bin/rails db:drop db:prepare first" if filled.any?
    end

    # --- plan: the cleaned records, by export key, before any write ---

    def plan
      @ingredients_by_key = @data["ingredients"].index_by { |ingredient| ingredient["key"] }
      @meals_by_key = @data["meals"].index_by { |meal| meal["key"] }
      @menus_by_key = @data["menus"].index_by { |menu| menu["key"] }
      check_keys
      @rows = plan_rows
      @ingredients = plan_ingredients
      @meals = @data["meals"]
      @menus = @data["menus"].reject { |menu| @cleanup["menus"]["exclude"].include?(menu["key"]) }
      included = @menus.map { |menu| menu["key"] }.to_set
      @lists = @data["shopping_lists"].select { |list| included.include?(list["menu"]) }
      @expected = expected_counts
    end

    def check_keys
      ingredients = @cleanup["ingredients"]
      created = ingredients["create"].keys
      collisions = created & @ingredients_by_key.keys
      raise Error, "ingredients.create reuses export keys: #{collisions.join(", ")}" if collisions.any?

      row_keys = @data["meals"].flat_map { |meal| meal["rows"].map { |row| row["key"] } }.to_set
      known = {
        "ingredient" => @ingredients_by_key.keys.to_set, "meal" => @meals_by_key.keys.to_set,
        "row" => row_keys, "menu" => @menus_by_key.keys.to_set
      }
      references = {
        "ingredient" => ingredients["delete"] + ingredients["merge"].to_a.flatten + ingredients["rename"].keys +
          ingredients["category"].keys + ingredients["buy_by"].keys + ingredients["equivalences"].keys +
          ingredients["omit_from_shopping_list"],
        "meal" => @cleanup["meals"]["archive"] + @cleanup["meals"]["rename"].keys + @cleanup["meals"]["clear_instructions"],
        "row" => @cleanup["rows"]["delete"] + @cleanup["rows"]["update"].keys,
        "menu" => @cleanup["menus"]["exclude"]
      }
      references["ingredient"] -= created
      missing = references.flat_map { |kind, keys| keys.reject { |key| known.fetch(kind).include?(key) } }
      raise Error, "#{CLEANUP_FILE} refers to unknown keys: #{missing.uniq.join(", ")}" if missing.any?
    end

    # Rows after rows.delete and rows.update, by meal key, in recipe order.
    def plan_rows
      deleted = @cleanup["rows"]["delete"].to_set
      updates = @cleanup["rows"]["update"]
      created = @cleanup["ingredients"]["create"]
      @data["meals"].to_h do |meal|
        rows = meal["rows"].each_with_index.sort_by { |row, index| [row["position"], index] }.map(&:first)
        planned = rows.reject { |row| deleted.include?(row["key"]) }.map do |row|
          update = updates.fetch(row["key"], {})
          unknown = update.keys - %w[quantity unit ingredient]
          raise Error, "rows.update #{row["key"]}: unknown fields #{unknown.join(", ")}" if unknown.any?

          ingredient = update.fetch("ingredient", row["ingredient"])
          unless @ingredients_by_key.key?(ingredient) || created.key?(ingredient)
            raise Error, "rows.update #{row["key"]}: unknown ingredient #{ingredient}"
          end

          {
            key: row["key"],
            ingredient: ingredient,
            quantity: update.key?("quantity") ? parse_quantity(update["quantity"], row["key"]) : Quantity.from_decimal(row["quantity"]),
            source_unit: update.fetch("unit", row["unit"]),
            note: row["note"]
          }
        end
        planned.each { |row| row[:unit] = recipe_unit(row[:source_unit], row[:key]) }
        [meal["key"], planned]
      end
    end

    def parse_quantity(value, key)
      Quantity.parse(value) || raise(Error, "rows.update #{key}: invalid quantity #{value.inspect}")
    end

    def recipe_unit(code, key)
      return "package" if CONTAINER_UNITS.include?(code)
      return code if Unit::CODES.include?(code)

      raise Error, "#{key}: unknown unit #{code.inspect}"
    end

    def plan_ingredients
      cleanup = @cleanup["ingredients"]
      own_rows = @rows.values.flatten.group_by { |row| row[:ingredient] }
      records = @data["ingredients"].to_h do |ingredient|
        record = {
          name: ingredient["name"], shopping_category: ingredient["shopping_category"],
          created_at: timestamp(ingredient["created_at"]), updated_at: timestamp(ingredient["updated_at"]),
          omit_from_shopping_list: false
        }
        record.merge!(buying_fields(ingredient, own_rows.fetch(ingredient["key"], [])))
        [ingredient["key"], record]
      end

      @aliases = {}
      cleanup["merge"].each do |source, target|
        raise Error, "ingredients.merge: #{source} merges into itself" if source == target
        raise Error, "ingredients.merge: #{target} is itself merged" if cleanup["merge"].key?(target)

        merge(records.fetch(target), records.delete(source))
        @aliases[source] = target
      end
      cleanup["delete"].each do |key|
        raise Error, "ingredients.delete: #{key} is merged" if @aliases.key?(key)
        raise Error, "ingredients.delete: #{key} is used by recipe rows" if own_rows.key?(key)

        records.delete(key)
        @aliases[key] = nil
      end
      cleanup["rename"].each { |key, name| records.fetch(resolve(key))[:name] = name }
      cleanup["create"].each do |key, fields|
        unknown = fields.keys - %w[name shopping_category buy_by]
        raise Error, "ingredients.create #{key}: unknown fields #{unknown.join(", ")}" if unknown.any?

        records[key] = {
          name: fields["name"], shopping_category: fields.fetch("shopping_category", "uncategorized"),
          buy_by: fields["buy_by"], omit_from_shopping_list: false
        }
      end
      cleanup["category"].each { |key, category| records.fetch(resolve(key))[:shopping_category] = category }
      cleanup["buy_by"].each { |key, buy_by| records.fetch(resolve(key))[:buy_by] = buy_by }
      cleanup["equivalences"].each do |key, fields|
        unknown = fields.keys - EQUIVALENCE_FIELDS
        raise Error, "ingredients.equivalences #{key}: unknown fields #{unknown.join(", ")}" if unknown.any?

        fields.each { |field, value| records.fetch(resolve(key))[field.to_sym] = value }
      end
      cleanup["omit_from_shopping_list"].each { |key| records.fetch(resolve(key))[:omit_from_shopping_list] = true }

      records.each do |key, record|
        next if record[:buy_by]

        record[:buy_by] = FALLBACK_BUY_BY
        @warnings << "#{key} (#{record[:name]}) has no rows and no shopping profile: buy_by set to #{FALLBACK_BUY_BY}"
      end
      records
    end

    def buying_fields(ingredient, rows)
      fields = { buy_by: nil, package_name: nil, package_size: nil, package_size_unit: nil,
        grams_per_piece: nil, grams_per_ml: nil }
      profile = ingredient["shopping_profile"]
      case profile&.dig("mode")
      when "bulk" then fields[:buy_by] = Ingredient::BUY_BY_OF_DIMENSION.fetch(dimension(profile["shopping_unit"]))
      when "piece" then fields[:buy_by] = "piece"
      when "package"
        fields[:buy_by] = "package"
        fields[:package_name] = profile["shopping_unit"]
        if profile["package_quantity"] && profile["package_unit"]
          unit, factor = PACKAGE_SIZE_UNITS.fetch(profile["package_unit"])
          fields[:package_size] = Quantity.decimal(Rational(profile["package_quantity"]) * factor)
          fields[:package_size_unit] = unit
        end
      else
        if rows.any?
          units = rows.map { |row| row[:source_unit] }
          most_used = units.tally.max_by { |unit, count| [count, -units.index(unit)] }.first
          fields[:buy_by] = Ingredient::BUY_BY_OF_DIMENSION.fetch(dimension(most_used))
          fields[:package_name] = most_used if fields[:buy_by] == "package"
        end
      end
      ingredient["measurement_references"].each do |reference|
        value = Quantity.decimal(Rational(reference["quantity"]) / Rational(reference["reference_quantity"]))
        fields[reference["kind"] == "density" ? :grams_per_ml : :grams_per_piece] = value
      end
      fields
    end

    # The target keeps its buying fields, copies equivalences where its own are
    # empty, and takes the source's category when it has none.
    def merge(target, source)
      %i[grams_per_piece grams_per_ml].each { |field| target[field] ||= source[field] }
      target[:buy_by] ||= source[:buy_by]
      target[:shopping_category] = source[:shopping_category] if target[:shopping_category] == "uncategorized"
    end

    # The key a reference points to after merges; nil when deleted.
    def resolve(key) = @aliases.key?(key) ? @aliases[key] : key

    def dimension(code) = @units.fetch(code)["dimension"]

    def expected_counts
      archived = @cleanup["meals"]["archive"]
      {
        "ingredients" => @ingredients.size,
        "meals" => @meals.size,
        "meal_meal_types" => @meals.sum { |meal| meal["meal_types"].size },
        "meal_preferred_weekdays" => @meals.sum { |meal| weekdays(meal).size },
        "meal_ingredients" => @rows.values.sum(&:size),
        "menus" => @menus.size,
        "menu_slots" => @menus.sum { |menu| menu["slots"].size },
        "shopping_lists" => @lists.size,
        "shopping_list_items" => @lists.sum { |list| list["items"].size }
      }.merge("archived meals" => archived.size)
    end

    # --- writes ---

    def import_ingredients
      @ingredient_ids = {}
      @ingredients.each do |key, record|
        @ingredient_ids[key] = Ingredient.create!(record).id
      end
    end

    def import_meals
      @meal_ids = {}
      archived = @cleanup["meals"]["archive"].to_set
      cleared = @cleanup["meals"]["clear_instructions"].to_set
      renamed = @cleanup["meals"]["rename"]
      @meals.each do |meal|
        key = meal["key"]
        raise Error, "#{key} has no meal type" if meal["meal_types"].empty?

        record = Meal.create!(
          name: renamed.fetch(key, meal["name"]),
          instructions: cleared.include?(key) ? nil : meal["description"],
          recipe_url: meal["recipe_url"],
          servings: meal["servings"],
          archived_at: archived.include?(key) ? @clock.now.utc : nil,
          created_at: timestamp(meal["created_at"]), updated_at: timestamp(meal["updated_at"])
        )
        meal["meal_types"].each { |code| record.meal_meal_types.create!(meal_type: code) }
        weekdays(meal).each { |weekday| record.meal_preferred_weekdays.create!(weekday: weekday) }
        @rows.fetch(key).each_with_index do |row, position|
          record.meal_ingredients.create!(ingredient_id: ingredient_id(row[:ingredient]), quantity: row[:quantity],
            unit: row[:unit], note: row[:note], position: position)
        end
        @meal_ids[key] = record.id
      end
    end

    # All seven weekdays mean any day, as none does.
    def weekdays(meal)
      weekdays = meal["preferred_weekdays"].uniq.sort
      weekdays.size == Weekday::NUMBERS.size ? [] : weekdays
    end

    def ingredient_id(key)
      resolved = resolve(key)
      @ingredient_ids.fetch(resolved) { raise Error, "no ingredient for #{key}" }
    end

    def import_menus
      @menu_ids = {}
      @menus.each do |menu|
        record = Menu.create!(week_start: Date.iso8601(menu["week_start"]), people_count: menu["people_count"],
          created_at: timestamp(menu["created_at"]), updated_at: timestamp(menu["updated_at"]))
        menu["slots"].each do |slot|
          raise Error, "#{menu["key"]}: a slot on weekday #{slot["weekday"]} has no meal type" unless slot["meal_type"]

          record.slots.create!(weekday: slot["weekday"], meal_type: slot["meal_type"], meal_id: @meal_ids.fetch(slot["meal"]))
        end
        @menu_ids[menu["key"]] = record.id
      end
    end

    def import_shopping_lists
      @lists.each do |list|
        missing_meals = list["meals_without_ingredients"].filter_map { |key| @meal_ids[key] }
        record = ShoppingList.create!(menu_id: @menu_ids.fetch(list["menu"]), people_count: list["people_count"],
          meals_without_ingredients: missing_meals, version: 1, source_digest: "",
          created_at: timestamp(list["created_at"]), updated_at: timestamp(list["updated_at"]))
        listed = Set.new
        list["items"].each do |item|
          key = resolve(item["ingredient"])
          ingredient = key && @ingredient_ids.fetch(key)
          # A merge can leave two items for one ingredient; the later one keeps its name only.
          ingredient = nil if ingredient && !listed.add?(ingredient)
          record.items.create!(list_item(item, ingredient))
        end
      end
    end

    def list_item(item, ingredient_id)
      quantity = item["quantity"] && BigDecimal(item["quantity"])
      unit = item["unit"]
      package_name = nil
      if CONTAINER_UNITS.include?(unit)
        package_name = unit
        unit = "package"
      end
      checked = item["checked_at"].present?
      {
        ingredient_id: ingredient_id, name: item["name"], shopping_category: item["shopping_category"],
        quantity: quantity, unit: quantity && unit, package_name: package_name,
        needed_quantity: quantity, needed_unit: quantity && unit, leftovers: [], meal_ids: [],
        status: quantity ? "calculated" : "partial", missing_equivalence: nil, in_menu: true,
        checked_at: checked ? timestamp(item["checked_at"]) : nil,
        checked_quantity: checked ? quantity : nil, checked_unit: checked && quantity ? unit : nil,
        created_at: timestamp(item["created_at"]), updated_at: timestamp(item["updated_at"])
      }
    end

    # Stored times in the export are UTC without a zone.
    def timestamp(text) = text && Time.find_zone!("UTC").parse(text)

    def verify_counts
      counts = TABLES.transform_values { |model| model.constantize.count }.merge("archived meals" => Meal.archived.count)
      mismatches = counts.filter_map do |table, count|
        "#{table}: expected #{@expected.fetch(table)}, imported #{count}" unless count == @expected.fetch(table)
      end
      raise Error, "import check failed:\n  #{mismatches.join("\n  ")}" if mismatches.any?

      counts
    end
  end
end
