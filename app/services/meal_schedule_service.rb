# Finds a minimum-cost assignment for all slots of a week. One slot outside a
# meal's preferred days costs more than every possible weekly repeat combined.
# Residual edges allow later assignments to revise earlier choices instead of
# getting stuck greedily. Archived meals and meals without a type are excluded.
class MealScheduleService
  Edge = Struct.new(:to, :reverse, :capacity, :cost)

  # Returns [{weekday:, meal_type:, meal:}] for every weekday and meal type.
  def call
    meal_types = MealType::CODES
    slot_count = Weekday::NUMBERS.size * meal_types.size
    exception_cost = slot_count + 1

    @graph = []
    source = node
    sink = node
    meals = Meal.active.preload(:meal_meal_types, :meal_preferred_weekdays).to_a
      .select { |meal| meal.meal_meal_types.any? }.shuffle
    meal_nodes = meals.to_h { |meal| [meal.id, node] }
    meals.each do |meal|
      edge(meal_nodes.fetch(meal.id), sink, 1, 0)
      edge(meal_nodes.fetch(meal.id), sink, 6, 1)
    end

    choices = []
    Weekday::NUMBERS.each do |weekday|
      day_nodes = meals.to_h do |meal|
        day_node = node
        edge(day_node, meal_nodes.fetch(meal.id), 1, 0)
        [meal.id, day_node]
      end
      meal_types.each do |type|
        slot = node
        edge(source, slot, 1, 0)
        meals.each do |meal|
          next unless meal.tagged?(type)

          cost = meal.outside_preferred_days?(weekday) ? exception_cost : 0
          assignment = edge(slot, day_nodes.fetch(meal.id), 1, cost)
          choices << [assignment, weekday, type, meal]
        end
      end
    end

    slot_count.times do
      distances = Array.new(@graph.length, Float::INFINITY)
      previous = Array.new(@graph.length)
      distances[source] = 0
      loop do
        changed = false
        @graph.each_with_index do |edges, from|
          next unless distances[from].finite?

          edges.each do |candidate|
            next unless candidate.capacity.positive?
            next unless distances[from] + candidate.cost < distances[candidate.to]

            distances[candidate.to] = distances[from] + candidate.cost
            previous[candidate.to] = [from, candidate]
            changed = true
          end
        end
        break unless changed
      end
      raise MenuGenerationService::InsufficientMealsError, I18n.t("menu.insufficient_meals") unless previous[sink]

      current = sink
      until current == source
        from, candidate = previous.fetch(current)
        candidate.capacity -= 1
        @graph[current][candidate.reverse].capacity += 1
        current = from
      end
    end

    choices.filter_map do |assignment, weekday, type, meal|
      { weekday: weekday, meal_type: type, meal: meal } if assignment.capacity.zero?
    end
  end

  private

  def node
    @graph << []
    @graph.length - 1
  end

  def edge(from, to, capacity, cost)
    forward = Edge.new(to, @graph[to].length, capacity, cost)
    backward = Edge.new(from, @graph[from].length, 0, -cost)
    @graph[from] << forward
    @graph[to] << backward
    forward
  end
end
