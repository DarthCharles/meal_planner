const storageKey = "comal.hasSignedIn";

export function hasSignedInOnDevice() {
  try {
    return window.localStorage.getItem(storageKey) === "1";
  } catch {
    return false;
  }
}

export function rememberSignInOnDevice() {
  try {
    window.localStorage.setItem(storageKey, "1");
  } catch {
    // Sign-in remains available on devices that block storage.
  }
}
