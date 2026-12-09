"use client";

type Option = { value: string; label: string };

type Props = {
  action: (formData: FormData) => void | Promise<void>;
  /** Hidden fields: id / orderId / returnTo */
  hidden: Record<string, string>;
  options: Option[];
  current: string;
  ariaLabel: string;
};

export function OrderCardStatus({
  action,
  hidden,
  options,
  current,
  ariaLabel,
}: Props) {
  return (
    <form action={action} className="admin-order-card-status">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <select
        name="status"
        defaultValue={current}
        aria-label={ariaLabel}
        className="admin-order-card-status-select"
        onChange={(event) => {
          event.currentTarget.form?.requestSubmit();
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </form>
  );
}
