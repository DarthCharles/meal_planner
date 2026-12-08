# frozen_string_literal: true

require "digest"
require "fileutils"
require "json"

module RecipeBook
  # Writes the recipe book to a JSON file that depends on neither the schema
  # nor database ids, plus a raw SQLite backup, so the database can be rebuilt
  # and reloaded. Reads with SQL only; it never writes to the database.
  #
  # Records refer to each other by export-local keys ("meal-5"). The number is
  # the source id, kept so a person can find the record in the backup.
  class Export
    FORMAT = "meal-planner-recipe-book"
    FORMAT_VERSION = 1
    EXPORT_FILE = "recipe-book.json"
    COUNTS_FILE = "counts.json"
    BACKUP_FILE = "development.sqlite3"
    WEEKDAY_NUMBERS = %w[monday tuesday wednesday thursday friday saturday sunday]
      .each_with_index.to_h { |name, index| [name, index + 1] }.freeze

    # Source tables whose every row must appear in the export.
    EXPORTED_TABLES = {
      "ingredients" => ->(data) { data["ingredients"].size },
      "ingredient_shopping_profiles" => ->(data) { data["ingredients"].count { |i| i["shopping_profile"] } },
      "ingredient_measurement_references" => ->(data) { data["ingredients"].sum { |i| i["measurement_references"].size } },
      "meals" => ->(data) { data["meals"].size },
      "meal_meal_types" => ->(data) { data["meals"].sum { |m| m["meal_types"].size } },
      "meal_preferred_days" => ->(data) { data["meals"].sum { |m| m["preferred_weekdays"].size } },
      "meal_ingredients" => ->(data) { data["meals"].sum { |m| m["rows"].size } },
      "menus" => ->(data) { data["menus"].size },
      "daily_meals" => ->(data) { data["menus"].sum { |m| m["slots"].size } },
      "shopping_lists" => ->(data) { data["shopping_lists"].size },
      "shopping_list_items" => ->(data) { data["shopping_lists"].sum { |l| l["items"].size } }
    }.freeze

    class Error < StandardError; end

    attr_reader :directory

    def initialize(directory:, connection: ActiveRecord::Base.connection, force: false, clock: Time)
      @directory = directory.to_s
      @connection = connection
      @force = force
      @clock = clock
    end

    def export_path = File.join(directory, EXPORT_FILE)
    def counts_path = File.join(directory, COUNTS_FILE)
    def backup_path = File.join(directory, BACKUP_FILE)

    # Returns the verified counts.
    def call
      if File.exist?(export_path) && !@force
        raise Error, "#{export_path} exists; keep it, or pass FORCE=1 to replace it"
      end

      FileUtils.mkdir_p(directory)
      backed_up = backup
      # One read transaction gives the export and the counts the same snapshot.
      data, database_counts = @connection.transaction { [build, table_counts] }
      write_atomically(export_path, JSON.pretty_generate(data) + "\n")
      counts = verify(database_counts:, backed_up:)
      write_atomically(counts_path, JSON.pretty_generate(counts) + "\n")
      counts
    end

    def build
      units = rows("SELECT id, code, dimension, CAST(factor AS TEXT) AS factor FROM units ORDER BY id")
      @unit_codes = units.to_h { |unit| [unit["id"], unit["code"]] }
      @weekday_numbers = rows("SELECT id, name FROM weekdays").to_h { |w| [w["id"], WEEKDAY_NUMBERS.fetch(w["name"])] }
      meal_types = rows("SELECT id, description, schedule_order FROM meal_types ORDER BY schedule_order, id")
      @meal_type_codes = meal_types.to_h { |type| [type["id"], type["description"]] }

      {
        "format" => FORMAT,
        "format_version" => FORMAT_VERSION,
        "exported_at" => @clock.now.utc.iso8601,
        "source" => { "schema_version" => schema_version },
        "catalogs" => {
          "units" => units.map { |unit| unit.slice("code", "dimension", "factor") },
          "meal_types" => meal_types.map { |type| type.slice("description", "schedule_order") }
        },
        "ingredients" => ingredients,
        "meals" => meals,
        "menus" => menus,
        "shopping_lists" => shopping_lists
      }
    end

    private

    def backup
      return false if File.exist?(backup_path)

      source = @connection.raw_connection
      destination = SQLite3::Database.new(backup_path)
      copy = SQLite3::Backup.new(destination, "main", source, "main")
      copy.step(-1)
      copy.finish
      result = destination.get_first_value("PRAGMA integrity_check")
      raise Error, "backup integrity check failed: #{result}" unless result == "ok"

      true
    ensure
      destination&.close
    end

    def ingredients
      profiles = rows(<<~SQL).index_by { |profile| profile["ingredient_id"] }
        SELECT ingredient_id, mode, shopping_unit_id, CAST(package_quantity AS TEXT) AS package_quantity, package_unit_id
        FROM ingredient_shopping_profiles
      SQL
      references = rows(<<~SQL).group_by { |reference| reference["ingredient_id"] }
        SELECT ingredient_id, kind, CAST(quantity AS TEXT) AS quantity,
          CAST(reference_quantity AS TEXT) AS reference_quantity, source, description, approximate
        FROM ingredient_measurement_references ORDER BY ingredient_id, kind
      SQL

      rows("SELECT * FROM ingredients ORDER BY id").map do |ingredient|
        id = ingredient["id"]
        profile = profiles[id]
        {
          "key" => key("ingredient", id),
          "name" => ingredient["name"],
          "shopping_category" => ingredient["shopping_category"],
          "shopping_profile" => profile && {
            "mode" => profile["mode"],
            "shopping_unit" => @unit_codes.fetch(profile["shopping_unit_id"]),
            "package_quantity" => profile["package_quantity"],
            "package_unit" => profile["package_unit_id"] && @unit_codes.fetch(profile["package_unit_id"])
          },
          "measurement_references" => references.fetch(id, []).map do |reference|
            reference.except("ingredient_id").merge("approximate" => reference["approximate"] == 1)
          end,
          "created_at" => ingredient["created_at"],
          "updated_at" => ingredient["updated_at"]
        }
      end
    end

    def meals
      types = rows("SELECT meal_id, meal_type_id FROM meal_meal_types").group_by { |row| row["meal_id"] }
      days = rows("SELECT meal_id, weekday_id FROM meal_preferred_days").group_by { |row| row["meal_id"] }
      recipe_rows = rows(<<~SQL).group_by { |row| row["meal_id"] }
        SELECT id, meal_id, ingredient_id, CAST(quantity AS TEXT) AS quantity, unit_id, preparation_note, position
        FROM meal_ingredients ORDER BY meal_id, position, id
      SQL

      rows("SELECT * FROM meals ORDER BY id").map do |meal|
        id = meal["id"]
        {
          "key" => key("meal", id),
          "name" => meal["name"],
          "description" => meal["description"],
          "recipe_url" => meal["recipe_url"],
          "servings" => meal["servings"],
          "meal_types" => types.fetch(id, []).map { |row| @meal_type_codes.fetch(row["meal_type_id"]) }.sort_by { |code| meal_type_order(code) },
          "preferred_weekdays" => days.fetch(id, []).map { |row| @weekday_numbers.fetch(row["weekday_id"]) }.sort,
          "rows" => recipe_rows.fetch(id, []).map do |row|
            {
              "key" => key("row", row["id"]),
              "ingredient" => key("ingredient", row["ingredient_id"]),
              "quantity" => row["quantity"],
              "unit" => @unit_codes.fetch(row["unit_id"]),
              "note" => row["preparation_note"],
              "position" => row["position"]
            }
          end,
          "created_at" => meal["created_at"],
          "updated_at" => meal["updated_at"]
        }
      end
    end

    def menus
      slots = rows(<<~SQL).group_by { |slot| slot["menu_id"] }
        SELECT days.menu_id, days.weekday_id, daily_meals.meal_type_id, daily_meals.meal_id
        FROM daily_meals JOIN days ON days.id = daily_meals.day_id
      SQL

      rows(<<~SQL).map do |menu|
        SELECT id, date("from") AS week_start, "from", "to", people_count, generation_notices, created_at, updated_at
        FROM menus ORDER BY id
      SQL
        {
          "key" => key("menu", menu["id"]),
          "week_start" => menu["week_start"],
          "from" => menu["from"],
          "to" => menu["to"],
          "people_count" => menu["people_count"],
          "generation_notices" => JSON.parse(menu["generation_notices"]),
          "slots" => slots.fetch(menu["id"], []).map do |slot|
            {
              "weekday" => @weekday_numbers.fetch(slot["weekday_id"]),
              "meal_type" => slot["meal_type_id"] && @meal_type_codes.fetch(slot["meal_type_id"]),
              "meal" => key("meal", slot["meal_id"])
            }
          end.sort_by { |slot| [slot["weekday"], meal_type_order(slot["meal_type"]), slot["meal"]] },
          "created_at" => menu["created_at"],
          "updated_at" => menu["updated_at"]
        }
      end
    end

    def shopping_lists
      items = rows("SELECT * FROM shopping_list_items ORDER BY shopping_list_id, id").group_by { |item| item["shopping_list_id"] }

      rows("SELECT * FROM shopping_lists ORDER BY id").map do |list|
        {
          "key" => key("shopping_list", list["id"]),
          "menu" => key("menu", list["menu_id"]),
          "people_count" => list["people_count"],
          "meals_without_ingredients" => JSON.parse(list["meals_without_ingredients"])
            .map { |id| id.is_a?(Integer) ? key("meal", id) : id },
          "items" => items.fetch(list["id"], []).map do |item|
            {
              "ingredient" => key("ingredient", item["ingredient_id"]),
              "name" => item["name"],
              "shopping_category" => item["shopping_category"],
              "quantity" => item["quantity"],
              "unit" => item["unit"],
              "presentation" => item["presentation"] && JSON.parse(item["presentation"]),
              "checked_at" => item["checked_at"],
              "created_at" => item["created_at"],
              "updated_at" => item["updated_at"]
            }
          end,
          "created_at" => list["created_at"],
          "updated_at" => list["updated_at"]
        }
      end
    end

    # Reads the written file back and checks it against the database.
    def table_counts
      EXPORTED_TABLES.keys.to_h do |table|
        [table, @connection.select_value("SELECT COUNT(*) FROM #{@connection.quote_table_name(table)}")]
      end
    end

    def verify(database_counts:, backed_up:)
      content = File.read(export_path)
      data = JSON.parse(content)
      raise Error, "unexpected format in #{export_path}" unless data["format"] == FORMAT

      tables = {}
      mismatches = []
      EXPORTED_TABLES.each do |table, counter|
        database = database_counts.fetch(table)
        exported = counter.call(data)
        tables[table] = { "database" => database, "exported" => exported }
        mismatches << "#{table}: database #{database}, export #{exported}" unless database == exported
      end
      mismatches.concat(dangling_references(data))
      raise Error, "export check failed:\n  #{mismatches.join("\n  ")}" if mismatches.any?

      {
        "export_file" => EXPORT_FILE,
        "export_sha256" => Digest::SHA256.hexdigest(content),
        "exported_at" => data["exported_at"],
        "verified_at" => @clock.now.utc.iso8601,
        "backup_file" => BACKUP_FILE,
        "backup_created" => backed_up,
        "tables" => tables
      }
    end

    def dangling_references(data)
      ingredients = data["ingredients"].map { |i| i["key"] }.to_set
      meals = data["meals"].map { |m| m["key"] }.to_set
      menus = data["menus"].map { |m| m["key"] }.to_set
      problems = []
      data["meals"].each do |meal|
        meal["rows"].each { |row| problems << "#{row["key"]} → #{row["ingredient"]}" unless ingredients.include?(row["ingredient"]) }
      end
      data["menus"].each do |menu|
        menu["slots"].each { |slot| problems << "#{menu["key"]} → #{slot["meal"]}" unless meals.include?(slot["meal"]) }
      end
      data["shopping_lists"].each do |list|
        problems << "#{list["key"]} → #{list["menu"]}" unless menus.include?(list["menu"])
      end
      problems.map { |problem| "dangling reference #{problem}" }
    end

    def schema_version
      @connection.select_value("SELECT MAX(version) FROM schema_migrations")
    end

    def meal_type_order(code)
      @meal_type_codes.values.index(code) || @meal_type_codes.size
    end

    def key(kind, id) = "#{kind}-#{id}"

    def rows(sql) = @connection.select_all(sql).to_a

    def write_atomically(path, content)
      temporary = "#{path}.tmp"
      File.write(temporary, content)
      File.rename(temporary, path)
    end
  end
end
