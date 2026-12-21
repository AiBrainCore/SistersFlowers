/** Production stays on the zone checkout until the owner turns this on. */
export function deliveryEngineV2Enabled() {
  return process.env.DELIVERY_ENGINE_V2_ENABLED === "true";
}

export function vietmapApiKey() {
  const key = process.env.VIETMAP_API_KEY?.trim() || "";
  return key;
}

export function vietmapConfigured() {
  return vietmapApiKey().length > 0;
}
