import { vietmapApiKey } from "@/lib/delivery-engine/flag";

const VIETMAP_ORIGIN = "https://maps.vietmap.vn";

export type AddressSuggestion = {
  refId: string;
  name: string;
  address: string;
  display: string;
};

export type ResolvedAddress = {
  refId: string;
  display: string;
  lat: number;
  lng: number;
  city: string;
  ward: string;
};

export type RouteResult = {
  distanceMeters: number;
  durationMs: number;
  vehicle: string;
};

export class VietmapError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function redact(url: string) {
  return url.replace(/apikey=[^&]+/gi, "apikey=***");
}

async function vietmapGet(path: string, params: Record<string, string>) {
  const key = vietmapApiKey();
  if (!key) throw new VietmapError(503, "map_not_configured");
  const url = new URL(path, VIETMAP_ORIGIN);
  url.searchParams.set("apikey", key);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });
    const ms = Date.now() - started;
    if (!response.ok) {
      console.error("[vietmap]", response.status, redact(url.pathname));
      throw new VietmapError(response.status, "map_request_failed");
    }
    const json = (await response.json()) as unknown;
    return { json, ms };
  } catch (error) {
    if (error instanceof VietmapError) throw error;
    console.error("[vietmap]", redact(path));
    throw new VietmapError(504, "map_timeout");
  } finally {
    clearTimeout(timer);
  }
}

function asRecord(value: unknown) {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

export function normalizeSuggestions(payload: unknown): AddressSuggestion[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .map((row) => {
      const item = asRecord(row);
      if (!item || typeof item.ref_id !== "string") return null;
      return {
        refId: item.ref_id,
        name: typeof item.name === "string" ? item.name : "",
        address: typeof item.address === "string" ? item.address : "",
        display:
          typeof item.display === "string"
            ? item.display
            : typeof item.name === "string"
              ? item.name
              : "",
      };
    })
    .filter((row): row is AddressSuggestion => Boolean(row?.display));
}

export function normalizePlace(payload: unknown, refId: string): ResolvedAddress {
  const item = asRecord(payload);
  const lat = Number(item?.lat);
  const lng = Number(item?.lng);
  if (!item || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new VietmapError(502, "map_bad_place");
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new VietmapError(502, "map_bad_coordinates");
  }
  return {
    refId,
    display: typeof item.display === "string" ? item.display : "",
    lat,
    lng,
    city: typeof item.city === "string" ? item.city : "",
    ward: typeof item.ward === "string" ? item.ward : "",
  };
}

export function normalizeRoute(payload: unknown, vehicle: string): RouteResult {
  const root = asRecord(payload);
  const paths = Array.isArray(root?.paths) ? root.paths : [];
  const first = asRecord(paths[0]);
  const distance = Number(first?.distance);
  const time = Number(first?.time);
  if (!Number.isFinite(distance) || distance < 0) {
    throw new VietmapError(502, "map_bad_route");
  }
  return {
    distanceMeters: Math.round(distance),
    durationMs: Number.isFinite(time) ? Math.round(time) : 0,
    vehicle,
  };
}

export async function vietmapAutocomplete(input: {
  text: string;
  focus?: { lat: number; lng: number } | null;
}) {
  const params: Record<string, string> = {
    text: input.text,
    display_type: "5",
  };
  if (input.focus) {
    params.focus = `${input.focus.lat},${input.focus.lng}`;
  }
  const { json, ms } = await vietmapGet("/api/autocomplete/v4", params);
  return { suggestions: normalizeSuggestions(json), ms };
}

export async function vietmapPlace(refId: string) {
  const { json, ms } = await vietmapGet("/api/place/v4", { refid: refId });
  return { place: normalizePlace(json, refId), ms };
}

export async function vietmapReverse(lat: number, lng: number) {
  const { json, ms } = await vietmapGet("/api/reverse/v4", {
    lat: String(lat),
    lng: String(lng),
    display_type: "1",
  });
  const rows = Array.isArray(json) ? json : [];
  const first = rows[0];
  return { place: normalizePlace(first, "reverse"), ms };
}

export async function vietmapRoute(input: {
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  vehicle: string;
}) {
  const key = vietmapApiKey();
  if (!key) throw new VietmapError(503, "map_not_configured");
  const url = new URL("/api/route/v4", VIETMAP_ORIGIN);
  url.searchParams.set("apikey", key);
  url.searchParams.append("point", `${input.from.lat},${input.from.lng}`);
  url.searchParams.append("point", `${input.to.lat},${input.to.lng}`);
  url.searchParams.set("vehicle", input.vehicle);
  url.searchParams.set("points_encoded", "true");
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
    const ms = Date.now() - started;
    if (!response.ok) {
      console.error("[vietmap]", response.status, "/api/route/v4");
      throw new VietmapError(response.status, "map_request_failed");
    }
    const json = (await response.json()) as unknown;
    return { route: normalizeRoute(json, input.vehicle), ms };
  } catch (error) {
    if (error instanceof VietmapError) throw error;
    console.error("[vietmap]", "/api/route/v4");
    throw new VietmapError(504, "map_timeout");
  } finally {
    clearTimeout(timer);
  }
}
