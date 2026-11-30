// Build-time feature flags (Vite env, read when the bundle is built).

/**
 * GPU pods (spec 13): the Offers, My pods and pod settings pages. On by
 * default; build with `VITE_FEATURE_GPU_PODS=false` to hide them.
 */
export const gpuPodsEnabled = import.meta.env.VITE_FEATURE_GPU_PODS !== "false";
