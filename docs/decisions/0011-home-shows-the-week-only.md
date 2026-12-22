# 0011. Home shows the week and does not plan or edit it

[Decision records](README.md)

**Status: accepted.**

## Context

Decided 2026-12-09. Home is the first screen after sign-in, and it is opened
most often mid-week to check what comes next. A screen that also plans next
week and changes meals mixes that quick look with tasks done once a week.

## Decision

Home shows the current week and links to its shopping list. Planning next week
lives in **Saved Menus**, and editing starts from a week page there. See
[Plan next week](../guides/menus.md#plan-next-week),
[See today and this week](../guides/menus.md#see-today-and-this-week), and
[Edit a menu](../guides/menus.md#edit-a-menu).

Not chosen: keeping the next-week card and meal changes on Home.

## Consequences

- Home has one job, and today's meals fill the first screen.
- Planning or changing a week takes a trip to Saved Menus. When the current
  week has no menu, Home links there.
