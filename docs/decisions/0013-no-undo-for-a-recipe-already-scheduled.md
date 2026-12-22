# 0013. Undo is not offered when the previous recipe is still in the week

[Decision records](README.md)

**Status: accepted.**

## Context

Decided 2026-12-20. Undoing a replacement sends a replacement back to the
previous recipe. A menu holds each recipe once, so the API rejects a
replacement with a recipe already scheduled in another slot of the menu
(`409 meal_already_scheduled`; see
[Scheduled meal changes errors](../reference/api.md#errors)). After some
replacements the previous recipe is still in another slot, and the undo
would fail.

## Decision

When the previous recipe is still scheduled in another slot, the notification
confirms the replacement without offering **Undo**. The API is unchanged. See
[Edit a menu](../guides/menus.md#edit-a-menu).

Not chosen:

- Letting the API accept a repeated recipe when the change is an undo. One
  rule for every replacement keeps menus valid however a change arrives.
- Offering Undo and explaining the failure afterward. An action that is known
  to fail is not offered.

## Consequences

- Undo never fails because of a repeated recipe.
- Reversing such a change takes a manual swap or replacement in the picker.
