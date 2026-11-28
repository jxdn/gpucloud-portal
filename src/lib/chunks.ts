// Route pages load as separate chunks (React.lazy). After a deploy the hashed
// file names change, so a tab that was opened before the deploy asks for a
// chunk that is gone: the gateway answers 404 for /assets/* and the dynamic
// import rejects. Browsers word that error differently.
const chunkErrorPatterns = [
  /failed to fetch dynamically imported module/i, // Chromium
  /error loading dynamically imported module/i, // Firefox
  /importing a module script failed/i, // Safari
  /unable to preload css/i, // Vite's preload helper, for a chunk's CSS
];

/** isChunkLoadError reports whether err is a failed dynamic import of a chunk. */
export function isChunkLoadError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  return chunkErrorPatterns.some((p) => p.test(err.message));
}
