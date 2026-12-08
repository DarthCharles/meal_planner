# Minimum-cost flow by successive shortest paths (Bellman-Ford, so residual
# edges may carry negative costs). Each unit of flow takes the cheapest path
# left, and residual edges let a later unit revise an earlier choice. Costs are
# integers.
class MinCostFlow
  Edge = Struct.new(:to, :reverse, :capacity, :cost) do
    def used? = capacity.zero?
  end

  def initialize
    @graph = []
  end

  # Adds a node and returns its index.
  def node
    @graph << []
    @graph.length - 1
  end

  # Adds an edge and returns it; after `send_flow`, `used?` tells whether a
  # unit-capacity edge carries flow.
  def edge(from, to, capacity, cost)
    forward = Edge.new(to, @graph[to].length, capacity, cost)
    @graph[from] << forward
    @graph[to] << Edge.new(from, @graph[from].length - 1, 0, -cost)
    forward
  end

  # Sends up to `units` units from source to sink, one cheapest path at a
  # time, and returns how many units arrived.
  def send_flow(source, sink, units)
    units.times do |sent|
      path = cheapest_path(source, sink)
      return sent unless path

      path.each do |from, edge|
        edge.capacity -= 1
        @graph[edge.to][edge.reverse].capacity += 1
      end
    end
    units
  end

  private

  # Returns [[from, edge], ...] from source to sink, or nil when the sink is
  # unreachable.
  def cheapest_path(source, sink)
    distances = Array.new(@graph.length)
    previous = Array.new(@graph.length)
    distances[source] = 0
    loop do
      changed = false
      @graph.each_with_index do |edges, from|
        next unless distances[from]

        edges.each do |edge|
          next unless edge.capacity.positive?

          distance = distances[from] + edge.cost
          next unless distances[edge.to].nil? || distance < distances[edge.to]

          distances[edge.to] = distance
          previous[edge.to] = [from, edge]
          changed = true
        end
      end
      break unless changed
    end
    return unless previous[sink]

    path = []
    current = sink
    until current == source
      step = previous.fetch(current)
      path.unshift(step)
      current = step.first
    end
    path
  end
end
