import { randomUUID } from "node:crypto";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import { recordFinanceEventAction } from "@/app/admin/invoices/actions";
import s from "@/app/admin/invoices/invoices.module.css";

export function FinanceDeliveryForm({
  orderId,
  t,
  manager,
  returnTo,
}: {
  orderId: string;
  t: AdminDictionary;
  manager: boolean;
  returnTo: "order" | "invoice";
}) {
  const c = t.invoices;
  return (
    <form action={recordFinanceEventAction} className={s.form}>
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="nonce" value={randomUUID()} />
      <p className={s.muted}>{c.deliveryHint}</p>
      <div className={s.grid}>
        <label className="admin-field">
          <span>{c.event}</span>
          <select name="type" defaultValue="arrived">
            <option value="arrived">{c.arrived}</option>
            <option value="refused">{c.refused}</option>
            <option value="redelivery">{c.redeliveryEvent}</option>
            {manager ? <option value="handover_corrected">{c.handoverCorrected}</option> : null}
          </select>
        </label>
        <label className="admin-field">
          <span>{c.actualTime}</span>
          <input type="datetime-local" name="occurredAt" />
          <small className={s.muted}>{c.timeHint}</small>
        </label>
      </div>
      <label className="admin-field">
        <span>{c.reason}</span>
        <input name="note" maxLength={1000} />
      </label>
      <div className={s.actions}>
        <button type="submit" className="admin-btn secondary">{c.saveEvent}</button>
      </div>
    </form>
  );
}
