"use client";

/** Compact mobile display: 2026-12-07 → 07-12-2026 */
export function ymdToDmy(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return value;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Shows compact DD-MM-YYYY, but tapping opens the native calendar picker
 * (avoids long localized date text overflowing half-width phone cells).
 *
 * Pattern: readable face underneath + full-size transparent type=date on top
 * so mobile Safari/Chrome open their calendar/wheel, not a text keyboard.
 *
 * Use <div> for the value face — never <span> inside .admin-field, or the
 * label rule (.admin-field > span / legacy .admin-field span) mutes it.
 */
export function StudioDateField({
  name = "deliveryDate",
  value,
  onChange,
  placeholder = "07-12-2026",
}: {
  name?: string;
  value: string;
  onChange: (ymd: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="studio-date-wrap">
      <div className="studio-date-display" aria-hidden="true">
        <div className="studio-date-text">
          {value ? ymdToDmy(value) : placeholder}
        </div>
      </div>
      <input
        type="date"
        name={name}
        className="studio-date-native"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={value ? ymdToDmy(value) : placeholder}
      />
    </div>
  );
}
