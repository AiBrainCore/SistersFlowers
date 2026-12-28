"use client";

import { useRef, useState } from "react";
import { SaveQrButton } from "@/components/save-qr-button";
import s from "./order-payment-compact.module.css";

function CopyValue({
  value,
  children,
  label,
  copiedLabel,
  className,
  replaceOnCopy = false,
  onFailure,
}: {
  value: string;
  children: React.ReactNode;
  label: string;
  copiedLabel: string;
  className?: string;
  replaceOnCopy?: boolean;
  onFailure?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      title={copied ? copiedLabel : label}
      aria-label={copied ? copiedLabel : `${label}: ${typeof children === "string" ? children : value}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
          onFailure?.();
        }
      }}
    >
      {replaceOnCopy && copied ? copiedLabel : children}
      <span className={replaceOnCopy ? s.srOnly : s.copyStatus} aria-live="polite">{copied ? copiedLabel : ""}</span>
    </button>
  );
}

export function OrderPaymentShare({
  qrImageUrl,
  payUrl,
  fileName,
  amountLabel,
  bankName,
  accountName,
  accountNumber,
  transferRef,
  showTitle = false,
  showAmount = false,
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
  sellerLabel?: string;
  showTitle?: boolean;
  showAmount?: boolean;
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
    copyLink: string;
    enlarge: string;
    close: string;
    copyError: string;
  };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  return (
    <div className={s.share}>
      {showTitle || showAmount ? (
        <div className={s.shareTitle}>
          <strong>{labels.title}</strong>
          {showAmount ? <strong>{amountLabel}</strong> : null}
        </div>
      ) : null}
      <div className={s.qrRow}>
        <button
          type="button"
          className={s.qrButton}
          onClick={() => dialog.current?.showModal()}
          aria-label={labels.enlarge}
          title={labels.enlarge}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrImageUrl} alt="VietQR" width={132} height={132} />
        </button>
        <dl className={s.bank}>
          <div>
            <dt className={s.srOnly}>{labels.bank}</dt>
            <dd className={s.bankName}>{bankName || "—"}</dd>
          </div>
          <div>
            <dt className={s.srOnly}>{labels.accountName}</dt>
            <dd>{accountName || "—"}</dd>
          </div>
          <div>
            <dt className={s.srOnly}>{labels.accountNumber}</dt>
            <dd>
              {accountNumber ? (
                <CopyValue value={accountNumber} label={`${labels.copy} · ${labels.accountNumber}`} copiedLabel={labels.copied} className={s.valueButton}>
                  {accountNumber}
                </CopyValue>
              ) : "—"}
            </dd>
          </div>
          <div>
            <dt className={s.srOnly}>{labels.transferRef}</dt>
            <dd>
              {transferRef ? (
                <CopyValue value={transferRef} label={`${labels.copy} · ${labels.transferRef}`} copiedLabel={labels.copied} className={s.valueButton}>
                  {transferRef}
                </CopyValue>
              ) : "—"}
            </dd>
          </div>
        </dl>
      </div>
      <div className={s.shareActions}>
        <CopyValue value={payUrl} label={labels.payLink} copiedLabel={labels.copied} className={s.copyLink} replaceOnCopy onFailure={() => setCopyFailed(true)}>
          {labels.copyLink}
        </CopyValue>
        <div className={s.saveQr}>
          <SaveQrButton
            qrImageUrl={qrImageUrl}
            fileName={fileName}
            label={labels.saveQr}
            savingLabel={labels.savingQr}
            errorLabel={labels.saveQrError}
          />
        </div>
      </div>
      {copyFailed ? (
        <div role="alert" className={s.copyError}>
          <span>{labels.copyError}</span>
          <input readOnly value={payUrl} aria-label={labels.payLink} onFocus={(e) => e.currentTarget.select()} />
        </div>
      ) : null}
      <dialog
        ref={dialog}
        className={s.dialog}
        aria-label={labels.enlarge}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className={s.dialogBody}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrImageUrl} alt="VietQR" width={360} height={360} />
          <strong>{amountLabel}</strong>
          <span>{bankName} · {accountNumber}</span>
          <span>{labels.transferRef}: {transferRef}</span>
          <button type="button" className="admin-btn secondary" onClick={() => dialog.current?.close()}>
            {labels.close}
          </button>
        </div>
      </dialog>
    </div>
  );
}
