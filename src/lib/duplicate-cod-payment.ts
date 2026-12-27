type PaymentEntry = {
  amount: number;
  kind?: string;
  status?: string;
  note?: string | null;
  createdAt?: Date;
};

/**
 * Older studio COD orders stored an initial COD entry when the order was created.
 * Marking the order paid later added a second entry for the actual payment.
 * Exclude only the initial entry for this specific historical pattern.
 */
export function withoutDuplicateCodPayment<T extends PaymentEntry>(payments: T[]): T[] {
  if (payments.length !== 2) return payments;
  const initial = payments.find(
    (p) =>
      p.kind === "cod" &&
      p.status === "confirmed" &&
      (p.note === "Recorded at create" || p.note === "Trusted COD recorded at create"),
  );
  const confirmation = payments.find(
    (p) =>
      p.kind === "full" &&
      p.status === "confirmed" &&
      p.note === "Marked paid by admin",
  );
  if (
    initial &&
    confirmation &&
    initial.amount > 0 &&
    initial.amount === confirmation.amount &&
    initial.createdAt &&
    confirmation.createdAt &&
    confirmation.createdAt.getTime() >= initial.createdAt.getTime()
  ) {
    return payments.filter((p) => p !== initial);
  }
  return payments;
}
