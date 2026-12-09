import type { Menu, MenuDay, MenuSlot } from "@api/types";

export type ScheduledSlot = { day: MenuDay; slot: MenuSlot };

export function findSlot(menu: Menu, slotId: string): ScheduledSlot | undefined {
  for (const day of menu.days) {
    const slot = day.slots.find((entry) => entry.id === slotId);
    if (slot) return { day, slot };
  }
}
