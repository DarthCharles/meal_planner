# 0006. The shared shopping list is a refreshable stored copy

[Decision records](README.md)

**Status: accepted.**

## Context

Once shopping starts, every device must see the same items and checkmarks,
but menus and recipes keep changing. A frozen snapshot never learned of those
changes, and the only way to renew it lost the checks.

## Decision

**Start shopping** stores the calculator's lines as the menu's list. Reads
report `stale` when the menu, recipes, buying fields, or people count would
give other lines, and an explicit refresh recalculates the items while
keeping checks. A checked item whose amount grows is reopened and keeps what
was bought.

Not chosen: a frozen snapshot with a stale flag, where restarting loses
checks.

## Consequences

- The list changes only when someone chooses **Update list**.
- Each write raises the list's `version`, which realtime events and
  `If-None-Match` reads use.
- See [Shopping lists](../guides/shopping-lists.md#update-a-list-after-the-menu-changes).
