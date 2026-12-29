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
          <span>{t.studio.customer}</span>
          <input name="customerName" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="admin-field">
          <span>{t.studio.phone}</span>
          <input name="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
      </div>
      <label className="admin-field">
        <span>{t.studio.email}</span>
        <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.studio.emailPlaceholder} />
      </label>
    </div>
  );
}
