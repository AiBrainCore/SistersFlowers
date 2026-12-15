"use client";

import { useFormStatus } from "react-dom";

type Labels = {
  field: string;
  save: string;
  replace: string;
  saving: string;
  encryptionBlocked: string;
};

function SubmitButton({
  encryptionReady,
  replace,
  labels,
}: {
  encryptionReady: boolean;
  replace: boolean;
  labels: Labels;
}) {
  const { pending } = useFormStatus();
  const label = pending ? labels.saving : replace ? labels.replace : labels.save;
  return (
    <button className="admin-btn" type="submit" disabled={!encryptionReady || pending} aria-busy={pending}>
      {label}
    </button>
  );
}

export function ProviderKeyForm({
  action,
  encryptionReady,
  replace,
  labels,
}: {
  action: (formData: FormData) => void | Promise<void>;
  encryptionReady: boolean;
  replace: boolean;
  labels: Labels;
}) {
  return (
    <form action={action} className="admin-animation-stack" autoComplete="off">
      <label className="admin-field">
        <span>{labels.field}</span>
        <input
          name="apiKey"
          type="password"
          autoComplete="new-password"
          required
          minLength={16}
          maxLength={400}
          disabled={!encryptionReady}
        />
      </label>
      {!encryptionReady ? <p className="admin-animation-error">{labels.encryptionBlocked}</p> : null}
      <SubmitButton encryptionReady={encryptionReady} replace={replace} labels={labels} />
    </form>
  );
}

export function PendingActionButton({
  action,
  label,
  pendingLabel,
  className = "admin-btn secondary",
}: {
  action: () => void | Promise<void>;
  label: string;
  pendingLabel: string;
  className?: string;
}) {
  return (
    <form action={action}>
      <PendingSubmit className={className} label={label} pendingLabel={pendingLabel} />
    </form>
  );
}

function PendingSubmit({
  className,
  label,
  pendingLabel,
}: {
  className: string;
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}
