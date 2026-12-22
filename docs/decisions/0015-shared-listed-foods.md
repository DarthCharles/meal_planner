# 0015. Households share one list of foods and answer for themselves

[Decision records](README.md)

**Status: accepted.**

## Context

A shopping list should say what to pick up at the store, one amount per
ingredient, whatever units the recipes use. Converting a cup or a piece to
weight needs the weight of that food. A catalog per household, built from typed
names, holds no weights, repeats the same food under different spellings, and
needs merging to repair it. Asking people what a cup of rice weighs is a
question they cannot answer without a scale.

## Decision

A food exists once, for every household, with its Spanish and English names,
store section, weights, and calories. These listed ingredients come from a food
list that ships with the app, built from USDA data, and live in the
`ingredients` table so that recipe rows have one real foreign key. This departs
from [0001](0001-reference-data-as-ruby-catalogs.md), which keeps small fixed
lists in Ruby. A household may add a food that is missing, which only it sees.
How a food is bought, with its brand and any weight corrections, is a separate
record per household and ingredient.

Not chosen: a catalog per household with merging, and a paid or AI lookup of
weights.

## Consequences

- No question ever asks what a cup or a piece weighs. A household may correct a
  weight, but nothing requires it.
- An unknown weight is guessed, 240 g for a cup and 100 g for a piece, and the
  amount is marked approximate. The piece guess can be far off.
- Synonyms help search and never match a typed name, because several foods
  share them.
- Listed ingredients cannot be duplicated, renamed, or moved to another section
  by a household, so there is no merging.
- A wrong name or weight is fixed for everyone by changing the food list and
  loading it again.
