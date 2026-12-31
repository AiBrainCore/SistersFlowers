"use client";

import { useState } from "react";
import { rushRewardAmount } from "@/features/ivory/flower-rush";

export function FlowerRushQuote({ percent, locale }: { percent: number; locale: string }) {
  const [original, setOriginal] = useState("");
  const subtotal=Number(original);
  const valid=Number.isSafeInteger(subtotal)&&subtotal>0;
  const discount=valid?rushRewardAmount(subtotal,percent):0;
  const money=(n:number)=>new Intl.NumberFormat("vi-VN").format(n)+" ₫";
  const vi=locale==="vi";
  return <>
    <label>{vi?"Tổng tiền hoa trước giảm (₫)":"Original flower subtotal (₫)"}{" "}
      <input required type="number" min={1} step={1} name="originalSubtotalVnd" value={original} onChange={e=>setOriginal(e.target.value)} />
    </label>
    {valid&&<p role="status">
      {vi?"Giảm":"Discount"}: <strong>{money(discount)}</strong> · {vi?"Tiền hoa sau giảm":"Discounted flower subtotal"}: <strong>{money(subtotal-discount)}</strong>
    </p>}
    <p>{vi?"Nhập giá hoa đã giảm vào đơn trước khi nhận thanh toán; phí giao hàng được tính riêng.":"Enter the discounted flower price in the order before collecting payment; delivery is separate."}</p>
  </>;
}
