import Link from "next/link";
import { resumeCatalogAiAction, retryCatalogAiAction } from "@/app/admin/actions";
import type { AdminDictionary, AdminLocale } from "@/i18n/admin-dictionaries";
import { activePause, usageToday } from "@/lib/catalog-ai/budget";
import { MAX_CATALOG_ATTEMPTS } from "@/lib/catalog-ai/retry";
import { prisma } from "@/lib/db";

type AiCopy = AdminDictionary["products"]["ai"];

function pauseText(ai: AiCopy, reason: string) {
  if (reason === "quota") return ai.pausedQuota;
  if (reason === "model") return ai.pausedModel;
  if (reason === "rate_limit") return ai.pausedRate;
  return ai.pausedAuth;
}

function errorText(ai: AiCopy, code: string | null) {
  if (code === "image") return ai.errImage;
  if (code === "validation") return ai.errValidation;
  if (code === "api") return ai.errApi;
  return ai.errInternal;
}

async function queueHealth() {
  const [pause, usage] = await Promise.all([activePause(), usageToday()]);
  const limited = usage.requests >= usage.limits.requests || usage.costMicros >= usage.limits.costMicros;
  return { pause, usage, limited };
}

function QueueNotice({ ai, health }: { ai: AiCopy; health: Awaited<ReturnType<typeof queueHealth>> }) {
  if (health.pause) {
    return (
      <div className="admin-ai-row">
        <p role="alert">{pauseText(ai, health.pause.reason)}</p>
        <form action={resumeCatalogAiAction}>
          <button type="submit" className="admin-btn secondary">{ai.resume}</button>
        </form>
      </div>
    );
  }
  return health.limited ? <p role="alert">{ai.limit}</p> : null;
}

export function ProductFormError({ t, error }: { t: AdminDictionary; error?: string }) {
  if (!error) return null;
  const ai = t.products.ai;
  const message =
    error === "missing_image" ? ai.imageMissing
    : error === "invalid_image" ? ai.imageInvalid
    : error === "storage_failed" ? ai.imageStorage
    : ai.formInvalid;
  return <p className="admin-ai-panel admin-ai-panel-error" role="alert">{message}</p>;
}

export async function CatalogAiPanel({
  productId,
  locked,
  t,
  locale,
}: {
  productId: string;
  locked: boolean;
  t: AdminDictionary;
  locale: AdminLocale;
}) {
  const state = await prisma.catalogAiState.findUnique({ where: { productId } });
  if (!state) return null;
  const ai = t.products.ai;
  const health = await queueHealth();
  const stale = state.status === "processing" && (!state.leaseUntil || state.leaseUntil < new Date());
  const status = locked ? "locked" : stale ? "pending" : state.status;
  const label =
    status === "locked" ? ai.locked
    : status === "done" ? ai.done
    : status === "processing" ? ai.processing
    : status === "error" ? ai.error
    : status === "failed" ? ai.failed
    : ai.pending;
  const problem = status === "error" || status === "failed";
  const canRetry = !locked && (problem || stale);
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  }).format(state.nextAttemptAt);

  return (
    <section className={`admin-ai-panel${problem ? " admin-ai-panel-error" : ""}`} aria-label={ai.title}>
      <div className="admin-ai-row">
        <div>
          <strong>{ai.title}</strong>
          <p>{label}</p>
          {problem ? (
            <>
              <p>{errorText(ai, state.errorCode)}</p>
              <p className="admin-ai-meta">
                {ai.attempt.replace("{n}", String(state.attempts)).replace("{max}", String(MAX_CATALOG_ATTEMPTS))}
                {status === "error" ? ` · ${ai.nextTry.replace("{time}", time)}` : ""}
                {state.lastError ? ` · ${state.lastError}` : ""}
              </p>
            </>
          ) : null}
        </div>
        {canRetry ? (
          <form action={retryCatalogAiAction}>
            <input type="hidden" name="id" value={productId} />
            <button type="submit" className="admin-btn">{ai.retry}</button>
          </form>
        ) : null}
      </div>
      {!locked && status !== "done" ? <QueueNotice ai={ai} health={health} /> : null}
    </section>
  );
}

export async function CatalogAiSummary({ t }: { t: AdminDictionary }) {
  const [health, counts, problems] = await Promise.all([
    queueHealth(),
    prisma.catalogAiState.groupBy({
      by: ["status"],
      where: { product: { contentLocked: false } },
      _count: { _all: true },
    }),
    prisma.catalogAiState.findMany({
      where: { status: { in: ["error", "failed"] }, product: { contentLocked: false } },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { productId: true, product: { select: { sku: true, nameVi: true } } },
    }),
  ]);
  if (!counts.length && !health.pause) return null;
  const ai = t.products.ai;
  const count = (...statuses: string[]) =>
    counts.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
  const waiting = count("pending", "processing");
  const failing = count("error", "failed");
  const usd = (micros: number) => (micros / 1_000_000).toFixed(micros > 0 && micros < 10_000 ? 4 : 2);
  return (
    <section className={`admin-ai-panel${failing || health.pause ? " admin-ai-panel-error" : ""}`} aria-label={ai.title}>
      <p className="admin-ai-meta">
        {ai.usage
          .replace("{requests}", String(health.usage.requests))
          .replace("{cost}", usd(health.usage.costMicros))
          .replace("{limit}", usd(health.usage.limits.costMicros))}
        {waiting ? ` · ${ai.waiting.replace("{n}", String(waiting))}` : ""}
        {failing ? ` · ${ai.problems.replace("{n}", String(failing))}` : ""}
      </p>
      <QueueNotice ai={ai} health={health} />
      {problems.length ? (
        <ul className="admin-ai-list">
          {problems.map((row) => (
            <li key={row.productId}>
              <Link href={`/admin/products/${row.productId}`}>{row.product.sku} · {row.product.nameVi}</Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
