import type {
  InvoicePayload,
  InvoiceProvider,
  ProviderContext,
  ProviderResult,
} from "./provider";
import { ProviderRejectedError } from "./provider";

export type MockBehavior =
  | "success"
  | "pending"
  | "timeout"
  | "lost_response"
  | "reject";

/** In-memory adapter for automated tests. It never contacts a network service. */
export class MockInvoiceProvider implements InvoiceProvider {
  readonly name = "mock";
  readonly mode = "test" as const;
  readonly records = new Map<string, { sellerId: string; result: ProviderResult; invoice: InvoicePayload }>();
  calls = 0;
  behavior: MockBehavior[] = [];

  constructor(behavior: MockBehavior[] = []) {
    this.behavior = behavior;
  }

  async validate(context: ProviderContext, invoice: InvoicePayload) {
    const errors: string[] = [];
    if (invoice.mode !== "test") errors.push("test_provider_official_forbidden");
    if (context.sellerId !== invoice.seller.sellerId) errors.push("seller_mismatch");
    return errors;
  }

  private async send(context: ProviderContext, invoice: InvoicePayload): Promise<ProviderResult> {
    this.calls += 1;
    const errors = await this.validate(context, invoice);
    if (errors.length) throw new ProviderRejectedError(errors.join(","));
    const key = `${context.sellerId}:${invoice.idempotencyKey}`;
    const existing = this.records.get(key);
    if (existing) return existing.result;
    const behavior = this.behavior.shift() || "success";
    if (behavior === "reject") return { state: "rejected", error: "mock_rejected" };
    if (behavior === "timeout") return new Promise<ProviderResult>(() => {});
    const n = String(this.records.size + 1).padStart(4, "0");
    const result: ProviderResult =
      behavior === "pending"
        ? { state: "processing", providerReference: `TEST-${n}` }
        : {
            state: "issued",
            providerReference: `TEST-${n}`,
            invoiceNumber: `TEST-${n}`,
            invoiceSeries: "TEST",
            invoiceTemplate: "TEST",
            taxAuthorityCode: null,
            issuedAt: new Date().toISOString(),
          };
    this.records.set(key, { sellerId: context.sellerId, result, invoice });
    if (behavior === "lost_response") return new Promise<ProviderResult>(() => {});
    return result;
  }

  complete(sellerId: string, idempotencyKey: string) {
    const key = `${sellerId}:${idempotencyKey}`;
    const record = this.records.get(key);
    if (!record) return;
    const ref =
      record.result.state === "processing" || record.result.state === "issued"
        ? record.result.providerReference || "TEST"
        : "TEST";
    record.result = {
      state: "issued",
      providerReference: ref,
      invoiceNumber: ref,
      invoiceSeries: "TEST",
      invoiceTemplate: "TEST",
      taxAuthorityCode: null,
      issuedAt: new Date().toISOString(),
    };
  }

  issue(context: ProviderContext, invoice: InvoicePayload) {
    return this.send(context, invoice);
  }
  adjust(context: ProviderContext, invoice: InvoicePayload) {
    return this.send(context, invoice);
  }
  replace(context: ProviderContext, invoice: InvoicePayload) {
    return this.send(context, invoice);
  }

  async getStatus(context: ProviderContext, lookup: { idempotencyKey: string }) {
    return (
      this.records.get(`${context.sellerId}:${lookup.idempotencyKey}`)?.result ||
      ({ state: "not_found" } as ProviderResult)
    );
  }

  async getDocuments(context: ProviderContext, providerReference: string) {
    const found = [...this.records.values()].find(
      (r) =>
        r.sellerId === context.sellerId &&
        r.result.state === "issued" &&
        r.result.providerReference === providerReference,
    );
    if (!found) return {};
    return { xml: `<test-invoice official="false"><reference>${providerReference}</reference></test-invoice>` };
  }

  async getReferences() {
    return { series: ["TEST"], templates: ["TEST"] };
  }
}
