import { afterEach, expect, it, vi } from "vitest";

import { hasSignedInOnDevice, rememberSignInOnDevice } from "./deviceSignIn";

afterEach(() => vi.unstubAllGlobals());

it("recognizes the device only while the sign-in flag is present", () => {
  const values = new Map<string, string>([["comal.locale", "es"]]);
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });

  expect(hasSignedInOnDevice()).toBe(false);
  rememberSignInOnDevice();
  expect(values).toEqual(
    new Map([
      ["comal.locale", "es"],
      ["comal.hasSignedIn", "1"],
    ]),
  );
  expect(hasSignedInOnDevice()).toBe(true);
  values.clear();
  expect(hasSignedInOnDevice()).toBe(false);
});

it("uses Welcome when getting the storage object throws", () => {
  vi.stubGlobal("window", {
    get localStorage() {
      throw new DOMException("Storage is blocked", "SecurityError");
    },
  });

  expect(rememberSignInOnDevice).not.toThrow();
  expect(hasSignedInOnDevice()).toBe(false);
});
