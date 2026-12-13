import { expect, it } from "vitest";

import { pickTicketProducts, ticketProducts } from "./ticketProducts";

it.each([0, 0.5, 0.999])("draws three distinct products from the pool with %s", (sample) => {
  const picked = pickTicketProducts(() => sample);

  expect(new Set(picked).size).toBe(3);
  expect(ticketProducts).toEqual(expect.arrayContaining(picked));
});
