// Build-time feature flags (Vite env, read when the bundle is built).

/**
 * GPU pods (spec 13): the Offers and My pods pages. Off until P1-5 fills
 * them in; `VITE_FEATURE_GPU_PODS=true npm run dev` shows the placeholders.
 */
export const gpuPodsEnabled = import.meta.env.VITE_FEATURE_GPU_PODS === "true";
