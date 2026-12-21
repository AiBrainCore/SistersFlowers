export type FreeDeliveryMode = "FREE_BASE_DISTANCE" | "FREE_WITHIN_RADIUS";

export type DeliveryPricingSettings = {
  active: boolean;
  baseDistanceMeters: number;
  baseFeeVnd: number;
  additionalKmFeeVnd: number;
  freeDeliveryEnabled: boolean;
  freeDeliveryThresholdVnd: number;
  freeDeliveryDistanceMeters: number;
  freeDeliveryMode: FreeDeliveryMode;
  roundingStepVnd: number;
  maxDistanceMeters: number | null;
  pricingVersion: number;
};

export type DeliveryPriceBreakdown = {
  ok: boolean;
  reason?:
    | "inactive"
    | "invalid_distance"
    | "invalid_subtotal"
    | "beyond_max";
  distanceMeters: number;
  baseFeeVnd: number;
  extraDistanceMeters: number;
  extraFeeVnd: number;
  freeApplied: boolean;
  roundingStepVnd: number;
  feeVnd: number | null;
  pricingVersion: number;
};

export const DEFAULT_DELIVERY_ENGINE_SETTINGS: DeliveryPricingSettings = {
  active: true,
  baseDistanceMeters: 5000,
  baseFeeVnd: 30000,
  additionalKmFeeVnd: 6000,
  freeDeliveryEnabled: true,
  freeDeliveryThresholdVnd: 1_000_000,
  freeDeliveryDistanceMeters: 5000,
  freeDeliveryMode: "FREE_WITHIN_RADIUS",
  roundingStepVnd: 1000,
  maxDistanceMeters: null,
  pricingVersion: 1,
};

function roundToStep(amount: number, step: number) {
  const safeStep = step > 0 ? step : 1;
  return Math.round(amount / safeStep) * safeStep;
}

export function priceDelivery(input: {
  distanceMeters: number;
  subtotalVnd: number;
  fulfillment: "delivery" | "pickup";
  settings: DeliveryPricingSettings;
}): DeliveryPriceBreakdown {
  const settings = input.settings;
  const base = {
    distanceMeters: input.distanceMeters,
    baseFeeVnd: settings.baseFeeVnd,
    extraDistanceMeters: 0,
    extraFeeVnd: 0,
    freeApplied: false,
    roundingStepVnd: settings.roundingStepVnd,
    pricingVersion: settings.pricingVersion,
  };

  if (input.fulfillment === "pickup") {
    return { ...base, ok: true, feeVnd: 0, distanceMeters: 0 };
  }
  if (!settings.active) {
    return { ...base, ok: false, reason: "inactive", feeVnd: null };
  }
  if (!Number.isFinite(input.distanceMeters) || input.distanceMeters < 0) {
    return { ...base, ok: false, reason: "invalid_distance", feeVnd: null };
  }
  if (!Number.isFinite(input.subtotalVnd) || input.subtotalVnd < 0) {
    return { ...base, ok: false, reason: "invalid_subtotal", feeVnd: null };
  }
  if (
    settings.maxDistanceMeters != null &&
    input.distanceMeters > settings.maxDistanceMeters
  ) {
    return { ...base, ok: false, reason: "beyond_max", feeVnd: null };
  }

  const distance = Math.round(input.distanceMeters);
  const extraDistanceMeters = Math.max(0, distance - settings.baseDistanceMeters);
  const extraFeeRaw = Math.round(
    (extraDistanceMeters * settings.additionalKmFeeVnd) / 1000,
  );
  const qualifies =
    settings.freeDeliveryEnabled &&
    Math.round(input.subtotalVnd) >= settings.freeDeliveryThresholdVnd;

  let fee = settings.baseFeeVnd + extraFeeRaw;
  let freeApplied = false;
  if (qualifies && settings.freeDeliveryMode === "FREE_BASE_DISTANCE") {
    fee = extraFeeRaw;
    freeApplied = fee === 0;
  } else if (
    qualifies &&
    settings.freeDeliveryMode === "FREE_WITHIN_RADIUS" &&
    distance <= settings.freeDeliveryDistanceMeters
  ) {
    fee = 0;
    freeApplied = true;
  }

  return {
    ...base,
    ok: true,
    distanceMeters: distance,
    extraDistanceMeters,
    extraFeeVnd: roundToStep(extraFeeRaw, settings.roundingStepVnd),
    freeApplied,
    feeVnd: roundToStep(fee, settings.roundingStepVnd),
  };
}

export function validateDeliveryPricingSettings(
  settings: DeliveryPricingSettings,
) {
  const errors: string[] = [];
  const ints: Array<[string, number]> = [
    ["baseDistanceMeters", settings.baseDistanceMeters],
    ["baseFeeVnd", settings.baseFeeVnd],
    ["additionalKmFeeVnd", settings.additionalKmFeeVnd],
    ["freeDeliveryThresholdVnd", settings.freeDeliveryThresholdVnd],
    ["freeDeliveryDistanceMeters", settings.freeDeliveryDistanceMeters],
    ["roundingStepVnd", settings.roundingStepVnd],
  ];
  for (const [name, value] of ints) {
    if (!Number.isInteger(value) || value < 0) errors.push(name);
  }
  if (settings.roundingStepVnd < 1) errors.push("roundingStepVnd");
  if (
    settings.maxDistanceMeters != null &&
    (!Number.isInteger(settings.maxDistanceMeters) ||
      settings.maxDistanceMeters < settings.baseDistanceMeters)
  ) {
    errors.push("maxDistanceMeters");
  }
  if (
    settings.freeDeliveryMode !== "FREE_BASE_DISTANCE" &&
    settings.freeDeliveryMode !== "FREE_WITHIN_RADIUS"
  ) {
    errors.push("freeDeliveryMode");
  }
  return errors;
}
