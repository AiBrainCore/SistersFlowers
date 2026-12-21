/** Distance delivery is the live checkout path. */
export function deliveryEngineV2Enabled() {
  return true;
}

export function vietmapApiKey() {
  const key = process.env.VIETMAP_API_KEY?.trim() || "";
  return key;
}

export function vietmapConfigured() {
  return vietmapApiKey().length > 0;
}
