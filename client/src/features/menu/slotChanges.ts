import type { ReplacePayload, SwapPayload } from "../../types";

export type SlotChange =
  | { kind: "replace"; slotId: string; payload: ReplacePayload }
  | { kind: "swap"; payload: SwapPayload };

/** The inverse expects exactly the meals the successful change put in the slots. */
export function reverseSlotChange(change: SlotChange): SlotChange {
  if (change.kind === "replace") {
    return {
      kind: "replace",
      slotId: change.slotId,
      payload: {
        expected_meal_id: change.payload.meal_id,
        meal_id: change.payload.expected_meal_id,
      },
    };
  }

  const { a, b } = change.payload;
  return {
    kind: "swap",
    payload: {
      a: { slot_id: a.slot_id, expected_meal_id: b.expected_meal_id },
      b: { slot_id: b.slot_id, expected_meal_id: a.expected_meal_id },
    },
  };
}

export type MissingSlot = "menu_not_found" | "slot_not_found";
