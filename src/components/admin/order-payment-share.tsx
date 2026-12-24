"use client";

import { PaymentCopyButton } from "@/components/payment-copy-button";
import { SaveQrButton } from "@/components/save-qr-button";

export function OrderPaymentShare({
  qrImageUrl,
  payUrl,
  fileName,
  amountLabel,
  bankName,
  accountName,
  accountNumber,
  transferRef,
  sellerLabel,
  labels,
}: {
  qrImageUrl: string;
  payUrl: string;
  fileName: string;
  amountLabel: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  transferRef: string;
  sellerLabel: string;
  labels: {
    title: string;
    hint: string;
    payLink: string;
    copy: string;
    copied: string;
    saveQr: string;
    savingQr: string;
    saveQrError: string;
    bank: string;
    accountName: string;
    accountNumber: string;
    transferRef: string;
    amount: string;
    seller: string;
  };
}) {
  return (
    <div className="admin-order-pay-share">
      <h3>{labels.title}</h3>
      <p>{labels.hint}</p>
      {sellerLabel ? (
        <p>
          <strong>{labels.seller}:</strong> {sellerLabel}
        </p>
      ) : null}
      <div className="admin-order-pay-share-grid">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrImageUrl} alt="VietQR" width={220} height={220} />
        <dl>
          <div>
            <dt>{labels.amount}</dt>
            <dd>{amountLabel}</dd>
          </div>
          <div>
            <dt>{labels.bank}</dt>
            <dd>{bankName || "—"}</dd>
          </div>
          <div>
            <dt>{labels.accountName}</dt>
            <dd>{accountName || "—"}</dd>
          </div>
          <div>
            <dt>{labels.accountNumber}</dt>
            <dd>
              {accountNumber || "—"}
              {accountNumber ? (
                <PaymentCopyButton
                  value={accountNumber}
                  label={labels.copy}
                  copiedLabel={labels.copied}
                />
              ) : null}
            </dd>
          </div>
          <div>
            <dt>{labels.transferRef}</dt>
            <dd>
              {transferRef || "—"}
              {transferRef ? (
                <PaymentCopyButton
                  value={transferRef}
                  label={labels.copy}
                  copiedLabel={labels.copied}
                />
              ) : null}
            </dd>
          </div>
          <div>
            <dt>{labels.payLink}</dt>
            <dd>
              <a href={payUrl} target="_blank" rel="noreferrer">
                {payUrl}
              </a>
              <PaymentCopyButton
                value={payUrl}
                label={labels.copy}
                copiedLabel={labels.copied}
              />
            </dd>
          </div>
        </dl>
      </div>
      <SaveQrButton
        qrImageUrl={qrImageUrl}
        fileName={fileName}
        label={labels.saveQr}
        savingLabel={labels.savingQr}
        errorLabel={labels.saveQrError}
      />
    </div>
  );
}
