require "test_helper"

class WeeklySchedulePlannerTest < ActiveSupport::TestCase
  Candidate = WeeklySchedulePlanner::Candidate

  test "fills every slot with a meal of its type, at most once per weekday" do
    candidates = [candidate("shared", %w[breakfast lunch dinner]), *pool("breakfast", 2), *pool("lunch", 2), *pool("dinner", 2)]
    slots = plan(candidates)

    assert_equal Weekday::NUMBERS.to_a.product(MealType::CODES), slots.map { |slot| [slot.weekday, slot.meal_type] }
    slots.group_by(&:weekday).each_value { |day| assert_equal 3, day.map(&:meal_id).uniq.size }
    by_id = candidates.index_by(&:id)
    assert slots.all? { |slot| by_id.fetch(slot.meal_id).meal_types.include?(slot.meal_type) }
  end

  test "the same seed gives the same plan, and meals without a type are left out" do
    candidates = [*pool("breakfast", 9), *pool("lunch", 9), *pool("dinner", 9), candidate("untyped", [])]
    first = plan(candidates, random: Random.new(7))
    assert_equal first, plan(candidates, random: Random.new(7))
    assert_not_includes first.map(&:meal_id), "untyped"
  end

  test "a slot outside preferred days costs more than any number of repeats" do
    monday_only = candidate("monday only", %w[lunch], [1])
    any_day = candidate("any day", %w[lunch])
    lunches = lunches(plan([monday_only, any_day, *pool("breakfast", 7), *pool("dinner", 7)]))
    assert_equal ["monday only", *Array.new(6, "any day")], lunches
  end

  test "a repeat within the week costs more than using a recent meal" do
    recent = candidate("recent", %w[lunch])
    fresh = candidate("fresh", %w[lunch])
    lunches = lunches(plan([recent, fresh, *pool("breakfast", 7), *pool("dinner", 7)], weeks_away: { "recent" => 0 }))
    assert_equal 1, lunches.count("recent")
  end

  test "recency prefers meals not planned in nearby weeks, and nearer weeks weigh more" do
    others = [*pool("breakfast", 7), *pool("dinner", 7)]
    recent = pool("lunch", 7)
    fresh = (1..7).map { |index| candidate("fresh lunch #{index}", %w[lunch]) }
    weeks_away = recent.to_h { |meal| [meal.id, 1] }
    assert_equal fresh.map(&:id).sort, lunches(plan([*recent, *fresh, *others], weeks_away: weeks_away)).sort

    older = (1..7).map { |index| candidate("older lunch #{index}", %w[lunch]) }
    weeks_away.merge!(older.to_h { |meal| [meal.id, 3] })
    assert_equal older.map(&:id).sort, lunches(plan([*recent, *older, *others], weeks_away: weeks_away)).sort

    far = (1..7).map { |index| candidate("far lunch #{index}", %w[lunch]) }
    weeks_away.merge!(far.to_h { |meal| [meal.id, 4] })
    lunches = lunches(plan([*far, *older, *others], weeks_away: weeks_away))
    assert_equal far.map(&:id).sort, lunches.sort
  end

  test "reports the first set of meal types, by size and position, with too few meals" do
    assert_shortfall({ meal_types: ["breakfast"], available: 0 }, [*pool("lunch", 1), *pool("dinner", 1)])

    shared = candidate("breakfast or dinner", %w[breakfast dinner])
    assert_shortfall({ meal_types: %w[breakfast dinner], available: 1 }, [shared, *pool("lunch", 1)])

    assert_nil WeeklySchedulePlanner.shortfall([shared, *pool("lunch", 1), *pool("dinner", 1)])
  end

  private

  def candidate(id, meal_types, preferred_weekdays = [])
    Candidate.new(id: id, meal_types: meal_types, preferred_weekdays: preferred_weekdays)
  end

  def pool(meal_type, count)
    (1..count).map { |index| candidate("#{meal_type} #{index}", [meal_type]) }
  end

  def plan(candidates, weeks_away: {}, random: Random.new(1))
    WeeklySchedulePlanner.new(candidates, weeks_away: weeks_away, random: random).call
  end

  def lunches(slots) = slots.select { |slot| slot.meal_type == "lunch" }.map(&:meal_id)

  def assert_shortfall(expected, candidates)
    assert_equal expected, WeeklySchedulePlanner.shortfall(candidates)
    error = assert_raises(ApplicationError) { plan(candidates) }
    assert_equal ["insufficient_meals", expected], [error.code, error.details]
  end
end
