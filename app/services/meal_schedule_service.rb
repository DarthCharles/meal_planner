# Finds a minimum-cost assignment for all configured slots. One preference exception
# costs more than every possible weekly repeat combined. Residual edges allow
# later assignments to revise earlier choices instead of getting stuck greedily.
class MealScheduleService
  Edge = Struct.new(:to, :reverse, :capacity, :cost)

  def call
    meal_types = MealType.scheduled.to_a
    slot_count = Meal::WEEKDAY_NAMES.size * meal_types.size
    if slot_count.zero?
      raise MenuGenerationService::InsufficientMealsError, I18n.t("menu.no_scheduled_meal_types")
    end
    exception_cost = slot_count + 1

    @graph = []
    source = node
    sink = node
    meals = Meal.includes(:meal_types, :preferred_weekdays).to_a.shuffle
    meal_nodes = meals.to_h { |meal| [meal.id, node] }
    meals.each do |meal|
      edge(meal_nodes.fetch(meal.id), sink, 1, 0)
      edge(meal_nodes.fetch(meal.id), sink, 6, 1)
    end

    choices = []
    Meal::WEEKDAY_NAMES.each do |weekday|
      day_nodes = meals.to_h do |meal|
        day_node = node
        edge(day_node, meal_nodes.fetch(meal.id), 1, 0)
        [meal.id, day_node]
      end
      meal_types.each do |type|
        slot = node
        edge(source, slot, 1, 0)
        meals.each do |meal|
          next unless meal.meal_types.any? { |meal_type| meal_type.id == type.id }

          exception = meal.preferred_days.any? && !meal.preferred_days.include?(weekday)
          assignment = edge(slot, day_nodes.fetch(meal.id), 1, exception ? exception_cost : 0)
          choices << [assignment, weekday, type, meal, exception]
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
      unless previous[sink]
        raise MenuGenerationService::InsufficientMealsError,
              I18n.t("menu.insufficient_meals")
      end

      current = sink
      until current == source
        from, candidate = previous.fetch(current)
        candidate.capacity -= 1
        @graph[current][candidate.reverse].capacity += 1
        current = from
      end
    end

    choices.filter_map do |assignment, weekday, type, meal, exception|
      if assignment.capacity.zero?
        { weekday: weekday, meal_type: type, meal: meal, exception: exception }
      end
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
