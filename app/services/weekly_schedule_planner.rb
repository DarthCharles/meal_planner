# Plans one meal for every weekday and meal type. A pure function of its
# arguments: candidates (meal types and preferred weekdays), recency, and the
# random generator that breaks ties.
#
# Hard rules: a slot gets a meal tagged for its type, and a meal appears at
# most once per weekday. Costs come in integer tiers, each outweighing any
# total of the tiers below it:
#
# 1. recency (lowest): each use of a meal costs `max(0, 4 - weeks away)`, where
#    weeks away is the distance to the nearest other week that uses it (D18);
# 2. each repeat of a meal within the week;
# 3. each slot outside the meal's preferred weekdays (highest; D19).
class WeeklySchedulePlanner
  Candidate = Data.define(:id, :meal_types, :preferred_weekdays) do
    def self.from(meal) = new(id: meal.id, meal_types: meal.meal_types, preferred_weekdays: meal.preferred_weekdays)

    def outside_preferred_days?(weekday) = preferred_weekdays.any? && !preferred_weekdays.include?(weekday)
  end

  Slot = Data.define(:weekday, :meal_type, :meal_id)

  RECENT_WEEKS = 4
  SLOT_COUNT = Weekday::NUMBERS.size * MealType::CODES.size
  MAXIMUM_RECENCY_TOTAL = RECENT_WEEKS * SLOT_COUNT
  REPEAT_COST = MAXIMUM_RECENCY_TOTAL + 1
  OUTSIDE_PREFERRED_DAYS_COST = (SLOT_COUNT * REPEAT_COST) + MAXIMUM_RECENCY_TOTAL + 1

  # The first set of meal types, by size and then catalog order, that has fewer
  # eligible candidates than types, as `{meal_types:, available:}`; nil when
  # every day can be filled. One day stands for all: preferred weekdays only
  # add cost.
  def self.shortfall(candidates)
    types = MealType::CODES
    (1..types.size).each do |size|
      types.combination(size).each do |set|
        available = candidates.count { |candidate| candidate.meal_types.intersect?(set) }
        return { meal_types: set, available: available } if available < size
      end
    end
    nil
  end

  # `weeks_away` maps a meal id to the weeks between the planned week and the
  # nearest other week that uses the meal; 0 counts the meal as already used
  # this week.
  def initialize(candidates, weeks_away: {}, random: Random.new)
    @candidates = candidates.select { |candidate| candidate.meal_types.any? }.shuffle(random: random)
    @weeks_away = weeks_away
  end

  # Returns a Slot for every weekday and meal type, or raises ApplicationError
  # `insufficient_meals` with the shortfall.
  def call
    shortfall = self.class.shortfall(@candidates)
    raise ApplicationError.invalid(:insufficient_meals, **shortfall) if shortfall

    flow = MinCostFlow.new
    source = flow.node
    sink = flow.node
    meal_nodes = @candidates.to_h do |candidate|
      meal_node = flow.node
      flow.edge(meal_node, sink, 1, 0)
      flow.edge(meal_node, sink, Weekday::NUMBERS.size - 1, REPEAT_COST)
      [candidate.id, meal_node]
    end

    choices = Weekday::NUMBERS.flat_map do |weekday|
      # One edge per meal and day keeps a meal to one slot per weekday.
      day_nodes = @candidates.to_h do |candidate|
        day_node = flow.node
        flow.edge(day_node, meal_nodes.fetch(candidate.id), 1, 0)
        [candidate.id, day_node]
      end
      MealType::CODES.flat_map do |meal_type|
        slot_node = flow.node
        flow.edge(source, slot_node, 1, 0)
        @candidates.select { |candidate| candidate.meal_types.include?(meal_type) }.map do |candidate|
          edge = flow.edge(slot_node, day_nodes.fetch(candidate.id), 1, cost(candidate, weekday))
          [edge, Slot.new(weekday: weekday, meal_type: meal_type, meal_id: candidate.id)]
        end
      end
    end

    # The shortfall check guarantees a complete week.
    raise "incomplete schedule" unless flow.send_flow(source, sink, SLOT_COUNT) == SLOT_COUNT

    choices.filter_map { |edge, slot| slot if edge.used? }
  end

  private

  def cost(candidate, weekday)
    recency = @weeks_away.key?(candidate.id) ? [RECENT_WEEKS - @weeks_away[candidate.id], 0].max : 0
    recency + (candidate.outside_preferred_days?(weekday) ? OUTSIDE_PREFERRED_DAYS_COST : 0)
  end
end
