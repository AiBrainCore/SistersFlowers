"use client";

import { useState } from "react";
import { updateOrderDetailsAction } from "@/app/admin/actions";
import {
  AdminDeliveryAddressSearch,
  type AdminDeliveryQuoteView,
} from "@/components/admin/admin-delivery-address-search";
import { StudioDateField } from "@/components/admin/studio-date-field";
import type { AdminDictionary, AdminLocale } from "@/i18n/admin-dictionaries";

type EditItem = {
  id: string;
  name: string;
  qty: number;
  price: number;
};

type EditOrder = {
  id: string;
  source: string;
  reference: string;
  saleCode: string | null;
  customerName: string;
  phone: string;
  email: string | null;
  address: string;
  zone: string;
  deliveryDate: string | null;
  deliveryTime: string | null;
  productionDate: string | null;
  fulfillment: string;
  recipientName: string | null;
  recipientPhone: string | null;
  notes: string | null;
  cardMessage: string | null;
  hotelName: string | null;
  roomNumber: string | null;
  anonymousSender: boolean;
  paymentStatus: string;
  depositAmount: number;
  deliveryFee: number | null;
  deliveryDistanceMeters: number | null;
  citySlug: string;
  items: EditItem[];
};

export function OrderEditForm({
  order,
  t,
  locale,
  error,
}: {
  order: EditOrder;
  t: AdminDictionary;
  locale: AdminLocale;
  error?: boolean | string;
}) {
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">(
    order.fulfillment === "pickup" ? "pickup" : "delivery",
  );
  const [quote, setQuote] = useState<AdminDeliveryQuoteView | null>(null);
  const [keptAddress, setKeptAddress] = useState(
    order.fulfillment !== "pickup" && Boolean(order.address),
  );
  const [deliveryDate, setDeliveryDate] = useState(order.deliveryDate || "");
  const [productionDate, setProductionDate] = useState(
    order.productionDate || "",
  );
  const deliveryReady =
    fulfillment === "pickup" || Boolean(quote) || keptAddress;

  return (
    <form
      action={updateOrderDetailsAction}
      className="studio-form"
      onSubmit={(event) => {
        if (!window.confirm(t.orders.editWarning)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={order.id} />
      {error ? (
        <p className="studio-form-error">
          {error === "quote_required" ? t.studio.quoteRequired : t.studio.error}
        </p>
      ) : null}

      <section className="admin-section">
        <h2>
          {order.source === "studio"
            ? order.saleCode || order.reference
            : order.reference}
          <span style={{ marginLeft: 8, fontSize: 13, opacity: 0.65 }}>
            {order.source === "studio"
              ? locale === "vi"
                ? "Studio"
                : "Studio"
              : locale === "vi"
                ? "Web"
                : "Web"}
          </span>
        </h2>
      </section>

      <section className="admin-section">
        <h2>{t.orders.buyer}</h2>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.studio.customer}</span>
            <input
              name="customerName"
              required
              defaultValue={order.customerName}
            />
          </label>
          <label className="admin-field">
            <span>{t.studio.phone}</span>
            <input
              name="phone"
              required
              inputMode="tel"
              defaultValue={order.phone === "—" ? "" : order.phone}
            />
          </label>
        </div>
        <label className="admin-field">
          <span>Email</span>
          <input
            name="email"
            type="email"
            defaultValue={order.email || ""}
          />
        </label>
        <label className="admin-check">
          <input
            type="checkbox"
            name="anonymousSender"
            defaultChecked={order.anonymousSender}
          />
          {t.orders.anonymousSender}
        </label>
      </section>

      <section className="admin-section">
        <h2>{t.orders.receiver}</h2>
        <div className="admin-choice-row" style={{ marginBottom: 14 }}>
          <label
            className={`admin-choice ${fulfillment === "delivery" ? "on" : ""}`}
          >
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={fulfillment === "delivery"}
              onChange={() => {
                setQuote(null);
                setKeptAddress(order.fulfillment === "delivery");
                setFulfillment("delivery");
              }}
            />
            {t.studio.delivery}
          </label>
          <label
            className={`admin-choice ${fulfillment === "pickup" ? "on" : ""}`}
          >
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={fulfillment === "pickup"}
              onChange={() => {
                setQuote(null);
                setKeptAddress(false);
                setFulfillment("pickup");
              }}
            />
            {t.studio.pickup}
          </label>
        </div>
        <div className="admin-grid-2 studio-datetime-row">
          <label className="admin-field">
            <span>{t.studio.date}</span>
            <StudioDateField
              value={deliveryDate}
              onChange={setDeliveryDate}
            />
          </label>
          <label className="admin-field">
            <span>{t.studio.time}</span>
            <input
              name="deliveryTime"
              defaultValue={order.deliveryTime || ""}
              placeholder="10:00"
            />
          </label>
        </div>
        <label className="admin-field">
          <span>{t.orders.productionDate}</span>
          <StudioDateField
            value={productionDate}
            onChange={setProductionDate}
            name="productionDate"
          />
          <span style={{ fontSize: 12, opacity: 0.7 }}>
            {t.orders.productionDateHint}
          </span>
        </label>
        {fulfillment === "delivery" ? (
          <AdminDeliveryAddressSearch
            locale={locale}
            t={t}
            citySlug={order.citySlug}
            subtotal={order.items.reduce(
              (sum, item) => sum + item.qty * item.price,
              0,
            )}
            initialAddress={order.address}
            initialFee={order.deliveryFee}
            initialDistanceMeters={order.deliveryDistanceMeters}
            keepSavedAddress={order.fulfillment === "delivery"}
            onQuote={(next, kept) => {
              setQuote(next);
              setKeptAddress(kept);
            }}
          />
        ) : (
          <>
            <input type="hidden" name="address" value={order.address || ""} />
            <input type="hidden" name="deliveryFee" value="0" />
            <p className="studio-photos-hint">{t.studio.pickupHint}</p>
          </>
        )}
        <input type="hidden" name="zone" value={order.zone || ""} />
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.studio.recipient}</span>
            <input
              name="recipientName"
              defaultValue={order.recipientName || ""}
            />
          </label>
          <label className="admin-field">
            <span>{t.studio.recipientPhone}</span>
            <input
              name="recipientPhone"
              inputMode="tel"
              defaultValue={order.recipientPhone || ""}
            />
          </label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{locale === "vi" ? "Khách sạn" : "Hotel"}</span>
            <input name="hotelName" defaultValue={order.hotelName || ""} />
          </label>
          <label className="admin-field">
            <span>{locale === "vi" ? "Phòng" : "Room"}</span>
            <input name="roomNumber" defaultValue={order.roomNumber || ""} />
          </label>
        </div>
        <label className="admin-field">
          <span>{t.studio.card}</span>
          <textarea
            name="cardMessage"
            rows={2}
            defaultValue={order.cardMessage || ""}
          />
        </label>
        <label className="admin-field">
          <span>{t.studio.notes}</span>
          <textarea name="notes" rows={2} defaultValue={order.notes || ""} />
        </label>
      </section>

      <section className="admin-section">
        <h2>{t.orders.items}</h2>
        {order.items.map((item) => (
          <div key={item.id} className="studio-line">
            <input type="hidden" name="itemId" value={item.id} />
            <label className="admin-field">
              <span>{t.studio.lineName}</span>
              <input name="itemName" required defaultValue={item.name} />
            </label>
            <div className="admin-grid-2">
              <label className="admin-field">
                <span>{t.studio.lineQty}</span>
                <input
                  name="itemQty"
                  type="number"
                  min={1}
                  required
                  defaultValue={item.qty}
                />
              </label>
              <label className="admin-field">
                <span>{t.studio.linePrice}</span>
                <input
                  name="itemPrice"
                  type="number"
                  min={0}
                  step={1000}
                  required
                  defaultValue={item.price}
                />
              </label>
            </div>
          </div>
        ))}
      </section>

      <section className="admin-section">
        <h2>{t.orders.payment}</h2>
        <label className="admin-field">
          <span>{t.common.status}</span>
          <select name="paymentStatus" defaultValue={order.paymentStatus}>
            <option value="unpaid">{t.studio.unpaid}</option>
            <option value="deposit">{t.studio.deposit}</option>
            <option value="paid">{t.studio.paid}</option>
            <option value="cod">{t.studio.cod}</option>
            <option value="pending">pending</option>
            <option value="refunded">refunded</option>
          </select>
        </label>
        <label className="admin-field">
          <span>{t.studio.depositAmount}</span>
          <input
            type="number"
            name="depositAmount"
            min={0}
            step={1000}
            defaultValue={order.depositAmount}
          />
        </label>
      </section>

      <div className="studio-sticky">
        <div>
          <div className="studio-sticky-total">{t.common.save}</div>
          <div className="studio-sticky-remain">
            {locale === "vi"
              ? "Lưu thay đổi đơn"
              : "Save order corrections"}
          </div>
        </div>
        <button
          type="submit"
          className="admin-btn"
          disabled={!deliveryReady}
        >
          {t.common.save}
        </button>
      </div>
    </form>
  );
}
