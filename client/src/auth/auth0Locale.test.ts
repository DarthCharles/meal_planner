import { expect, it } from "vitest";

import { auth0Locale } from "./auth0Locale";

it("prefers Latin American Spanish and falls back to generic Spanish", () => {
  expect(auth0Locale("es")).toBe("es-419 es");
});

it("requests English for the English locale", () => {
  expect(auth0Locale("en")).toBe("en");
});
