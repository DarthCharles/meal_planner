# How menu generation works

[Project documentation](../../README.md)

This page explains how the server chooses a week's meals, for contributors who
change the planner. The rules a client can rely on, such as which meals are
eligible and the `insufficient_meals` error, are in
[Generate a menu](../reference/api.md#generate-a-menu).

The planner lives in two classes:

- [`WeeklySchedulePlanner`](../../app/services/weekly_schedule_planner.rb) turns
  the recipe library and the planning rules into a network and reads the menu
  back out of the result. It works only on plain values, so its tests need no
  database.
- [`MinCostFlow`](../../app/services/min_cost_flow.rb) is a generic solver for
  that network. It knows nothing about meals.

[`MenuGenerationService`](../../app/services/menu_generation_service.rb) loads
the candidates and their recency from the household's recipe library and
saved menus. It calls the planner and saves the menu for the same household.
[Scheduled generation](../development/backend.md#schedule-menu-generation)
runs a separate plan for each active household.

## The problem

A week has 21 slots: seven weekdays, each with a breakfast, a lunch, and a
dinner. Each slot needs one meal from the library.

Two rules must always hold:

- A slot gets a meal tagged for the slot's meal type.
- A meal appears at most once per weekday.

Three preferences decide between the menus that follow those rules, most
important first:

1. Plan each meal on its preferred weekdays, when it has any.
2. Repeat meals within the week as little as possible.
3. Avoid meals planned in nearby weeks.

Filling slots one at a time gets stuck easily. Suppose a library has one meal
tagged for breakfast and lunch, one tagged only for breakfast, and one only for
dinner. If Monday's breakfast takes the shared meal, Monday's lunch has nothing
left. The planner instead considers the whole week at once.

## The model

### The week as a flow network

A min-cost flow problem sends units from a source to a sink through a network
of edges. Each edge has a capacity, the most units it can carry, and a cost
for each unit it carries. The solver sends the required units at the lowest
total cost.

The planner sends 21 units, one per slot. Each unit travels this path:

```mermaid
flowchart LR
  source((source)) -->|"capacity 1"| slot["Tuesday lunch"]
  slot -->|"capacity 1, cost: preferred days + recency"| day["meal X on Tuesday"]
  day -->|"capacity 1"| meal["meal X"]
  meal -->|"capacity 1, cost 0"| sink((sink))
  meal -->|"capacity 6, cost: repeat"| sink
```

Each kind of edge carries one rule:

| Edge | Exists | Capacity | Cost | Rule it enforces |
| --- | --- | --- | --- | --- |
| source → slot | For every weekday and meal type | 1 | 0 | Every slot is filled once |
| slot → meal on that weekday | Only when the meal is tagged for the slot's type | 1 | Preferred days and recency | A slot gets a meal of its type |
| meal on a weekday → meal | For every meal and weekday | 1 | 0 | A meal appears at most once per weekday |
| meal → sink, first | For every meal | 1 | 0 | The first use in the week is free |
| meal → sink, more | For every meal | 6 | Repeat cost | Each further use is a repeat |

After the solver runs, every slot → meal edge that carries a unit is a choice
in the menu: that meal fills that slot.

### Cost tiers

Each preference is a cost, and the costs come in tiers. Each tier costs more
than the largest possible total of every tier below it, so a lower tier only
breaks ties within the higher ones:

| Tier | Cost | Why this value |
| --- | --- | --- |
| Recency (lowest) | `max(0, 4 − weeks away)` per use: 3, 2, or 1 for a meal planned one, two, or three weeks away | At most 4 per slot, so at most 4 × 21 = 84 for the week |
| Repeat within the week | 85 per repeat | More than the largest recency total |
| Outside preferred weekdays (highest) | 1870 per slot | More than 21 repeats plus the largest recency total: 21 × 85 + 84 + 1 |

As a result, the planner never moves a meal off its preferred weekdays to
avoid a repeat, and never repeats a meal to avoid one from last week.

Weeks away is the distance to the nearest other menu, earlier or later, that
uses the meal. When generation replaces a week, the meals of the menu it
replaces count as zero weeks away and cost 4, so the new menu differs where
the library allows.

## How it works

### How the solver finds the cheapest plan

`MinCostFlow` sends one unit at a time along the cheapest path that still has
capacity, using the Bellman-Ford shortest-path algorithm.

When a unit crosses an edge, the solver adds a reverse edge with the negative
cost. A later unit can travel that reverse edge to undo an earlier choice and
move it somewhere better. In the example above, the unit for Monday's lunch
finds no free lunch meal. It travels the reverse edge from the shared meal
back to Monday's breakfast, and the breakfast-only meal takes Monday's
breakfast instead. Because every unit takes the cheapest path available, the
result is a cheapest complete week, not just a complete one.

For a library of a few dozen meals the network has a few hundred nodes, and
the solver finishes well under a second.

### Ties and randomness

Most libraries allow many weeks with the same total cost. The planner shuffles
the candidates before building the network, so the order the solver sees them
in, and therefore the week it returns, changes between runs.
`MenuGenerationService.new(random:)` accepts a seeded `Random`, which tests use
to get the same week every time.

### Checking that a week is possible

Before building the network, `WeeklySchedulePlanner.shortfall` checks every
set of meal types, single types first, then pairs, then all three. A set of
types needs at least as many distinct meals as it has types, because one day
holds each meal at most once. For example, if the only meal tagged for
breakfast or dinner is one shared meal, no day can have both.

The first set that falls short is reported as `insufficient_meals`, with the
set and the number of meals it has. When every set passes, a complete week
always exists, by Hall's marriage theorem, so the solver always fills all 21
slots. Preferred weekdays never make a week impossible; they only add cost.

Archived meals and meals without a meal type are not candidates.

## Extending it

### Adding a preference

A new preference is usually one more cost in `WeeklySchedulePlanner#cost`, the
cost of a slot → meal edge. Before adding one, decide:

- **Its tier.** Choose which preferences it must never override and which it
  only breaks ties for. If it shares a tier with another preference, the two
  trade off against each other; if it gets its own tier, its cost must exceed
  the largest total of every tier below it, and every tier above it must grow
  to stay larger than the new total.
- **Whether it should exclude or only discourage.** The solver always returns
  a cheapest week. A plain penalty for a group of meals means they never
  appear while cheaper alternatives exist. To make meals appear less often
  rather than never, tie the penalty to time, as recency does: a meal costs
  more only while it was planned recently, so it comes back once the others
  have had their turn.

For example, a per-meal rating could set how long a meal rests between menus:
a well-liked meal rests one week and a less-liked one six. That changes the
recency cost from a fixed four-week window to one that depends on the meal,
and the recency tier's largest total grows with the longest rest, so the
repeat and preferred-weekday costs must grow with it.

Add a planner test for each new cost that shows it winning over the tier below
and losing to the tier above, as the existing tier tests do.
