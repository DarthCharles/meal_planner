const FONTS = ['1em "Lora Variable"', '1em "Source Sans 3 Variable"'];
const MAX_WAIT_MS = 1000;

/**
 * Resolves once the app's fonts can be painted, so the first render doesn't
 * flash a fallback font. A slow or failed font delays the app by one second at most.
 */
export async function fontsReady(): Promise<void> {
  await Promise.race([
    Promise.allSettled(FONTS.map((font) => document.fonts.load(font))),
    new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS)),
  ]);
}
