"use client";

import { useState } from "react";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import { CustomerPicker, type CustomerOption } from "./customer-picker";
import s from "@/app/admin/customers/customers.module.css";

function displayPhone(phone: string | null) {
  if (!phone) return "";
  return phone.startsWith("84") && phone.length >= 10 ? `0${phone.slice(2)}` : phone;
}

export function StudioCustomerFields({ t }: { t: AdminDictionary }) {
  const c = t.customers.crm;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  function select(customer: CustomerOption | null) {
    setName(customer?.name || "");
    setPhone(displayPhone(customer?.phone || null));
    setEmail(customer?.email || "");
  }

  return (
    <div className={s.stack}>
      <p className={s.muted}>{c.studioCustomerHint}</p>
      <CustomerPicker copy={c} onSelect={select} />
      <div className="admin-grid-2">
        <label className="admin-field">
          <span>{t.studio.buyerNameLabel}</span>
          <input name="customerName" required value={name} onChange={(e) => setName(e.target.value)} />
          <small className={s.muted}>{t.studio.buyerNameHint}</small>
        </label>
        <label className="admin-field">
          <span>{t.studio.buyerPhoneLabel}</span>
          <input name="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <small className={s.muted}>{t.studio.buyerPhoneHint}</small>
        </label>
      </div>
      <label className="admin-field">
        <span>{t.studio.buyerEmailLabel}</span>
        <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.studio.emailPlaceholder} />
        <small className={s.muted}>{t.studio.buyerEmailHint}</small>
      </label>
    </div>
  );
}
