require "test_helper"

# Checks catalog content and the transaction around a batch of recipe saves.
class CookbookCopyServiceTest < ActiveSupport::TestCase
  include CookbookIngredients

  test "all 40 recipes save in both languages without warnings or new ingredients" do
    load_cookbook_ingredients
    recipes = Cookbook::RECIPES
    assert_equal 40, recipes.size
    assert_equal recipes.size, Cookbook::BY_CODE.size
    assert_equal MealType::CODES.sort, recipes.flat_map { |recipe| recipe.fetch(:meal_types) }.uniq.sort
    MealType::CODES.each do |type|
      assert_operator recipes.count { |recipe| recipe.fetch(:meal_types).include?(type) }, :>=, 7, type
    end

    ingredients = Cookbook.ingredients_by_code(recipes)
    assert_no_difference -> { Ingredient.count } do
      Cookbook::LOCALES.each do |locale|
        kitchen = create_household(name: "Cookbook #{locale}")
        names = recipes.map { |recipe| IngredientName.normalize(recipe.fetch(:"name_#{locale}")) }
        assert_equal recipes.size, names.uniq.size, locale
        kitchen.with_write_lock do
          recipes.each do |recipe|
            code = recipe.fetch(:code)
            meal = kitchen.meals.build(cookbook_code: code)
            attributes = Cookbook.meal_attributes(recipe, locale: locale, ingredients: ingredients, servings: recipe.fetch(:servings))
            warnings = MealSaveService.new.save!(household: kitchen, meal: meal, attributes: attributes)
            assert meal.persisted?, "#{code} (#{locale})"
            assert_empty warnings, "#{code} (#{locale})"
          rescue ApplicationError => error
            flunk "#{code} (#{locale}): #{error.fields.inspect}"
          end
        end
        assert_equal recipes.size, kitchen.meals.active.count
      end
    end
  end

  test "every scaled recipe saves with valid, round-trippable quantities at one and one hundred servings" do
    load_cookbook_ingredients
    recipes = Cookbook::RECIPES

    assert_no_difference -> { Ingredient.count } do
      [1, 100].each do |count|
        kitchen = create_household(people_count: count)
        result = CookbookCopyService.new.call(household: kitchen, codes: recipes.pluck(:code), locale: "es")
        assert_empty result.skipped
        assert_equal recipes.pluck(:code), result.created.map(&:cookbook_code)
        result.created.zip(recipes).each do |meal, recipe|
          assert_equal count, meal.servings
          expected = Cookbook.scale(recipe, servings: count).fetch(:ingredients).pluck(:quantity)
          assert_equal expected, meal.meal_ingredients.map(&:quantity)
          meal.meal_ingredients.each do |row|
            assert Quantity.within_bounds?(row.quantity), "#{meal.cookbook_code}, #{row.ingredient.code}, #{count}"
            assert_equal row.quantity, Quantity.parse(Quantity.format(row.quantity))
          end
        end
      end
    end
  end

  test "an invalid second save rolls back the first meal and its associations" do
    recipes = Cookbook::RECIPES.first(2)
    load_cookbook_ingredients(recipes)
    codes = recipes.pluck(:code)
    attributes = Cookbook.method(:meal_attributes)
    invalid_second = lambda do |recipe, **options|
      values = attributes.call(recipe, **options)
      next values unless recipe == recipes.last

      assert household.meals.exists?(cookbook_code: codes.first)
      values.merge(servings: 0)
    end

    assert_no_difference [-> { household.meals.count }, -> { MealIngredient.count }, -> { MealMealType.count }] do
      Cookbook.stub(:meal_attributes, invalid_second) do
        error = assert_raises(ApplicationError) do
          CookbookCopyService.new.call(household: household, codes: codes, locale: "es")
        end
        assert_equal "validation_failed", error.code
        assert_includes error.fields.fetch("servings").pluck(:code), "in"
      end
    end
  end

  test "PostgreSQL enforces one active code per household and allows archived copies" do
    code = Cookbook::RECIPES.first.fetch(:code)
    first = create_meal("First", cookbook_code: code)
    assert_raises ActiveRecord::RecordNotUnique do
      Meal.transaction(requires_new: true) { create_meal("Second", cookbook_code: code) }
    end
    create_meal("Second kitchen", cookbook_code: code, household: create_household)
    first.archive!
    create_meal("Replacement", cookbook_code: code)
    assert_equal 1, household.meals.active.where(cookbook_code: code).count
    assert_equal 2, household.meals.where(cookbook_code: code).count
  end
end
