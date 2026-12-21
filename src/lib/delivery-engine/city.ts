function fold(value: string) {
  return value
    .replace(/đ/gi, "d")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/** Match VIETMAP city text to the shop city. Do not guess from a district alone. */
export function addressMatchesCity(citySlug: string, city: string, display: string) {
  const text = fold(`${city} ${display}`);
  if (citySlug === "danang") {
    return text.includes("da nang");
  }
  if (citySlug === "dalat") {
    return text.includes("da lat");
  }
  return false;
}
