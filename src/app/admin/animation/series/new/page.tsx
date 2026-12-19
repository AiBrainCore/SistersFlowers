import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { canConfigureAnimationStudio, canUseAnimationStudio } from "@/features/animation-studio/authz";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { createSeriesAction } from "../../actions";
import { LocaleSuggestFields } from "../../locale-suggest-fields";

export default async function NewAnimationSeriesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const staff = await requireStaff();
  if (!canUseAnimationStudio(staff.role)) redirect("/admin?denied=1");
  if (!canConfigureAnimationStudio(staff.role)) redirect("/admin/animation");
  if (!(await isAnimationStudioEnabled())) redirect("/admin/animation");
  const { t } = await getAdminT();
  const copy = t.animation;
  const query = await searchParams;

  return (
    <AdminShell title={copy.createSeriesWizard} section="animation">
      <p><Link href="/admin/animation">{copy.back}</Link></p>
      {query.error ? <p className="admin-animation-error">{copy.errorGeneric}: {query.error}</p> : null}
      <form action={createSeriesAction} className="admin-card admin-animation-stack">
        <label className="admin-field">
          <span>{copy.slug}</span>
          <input name="slug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
        </label>
        <LocaleSuggestFields
          includeSynopsis
          labels={{
            sourceLanguage: copy.sourceLanguage,
            suggestTranslations: copy.suggestTranslations,
            translationReview: copy.translationReview,
            translationNeedsReview: copy.translationNeedsReview,
            confirmTranslations: copy.confirmTranslations,
            paidTranslationOff: copy.paidTranslationOff,
            allowPaidTranslation: copy.allowPaidTranslation,
            titleLabel: copy.titleLabel,
            synopsis: copy.synopsis,
          }}
        />
        <label className="admin-field">
          <span>{copy.bibleNotes}</span>
          <textarea name="bibleNotes" />
        </label>
        <button className="admin-btn" type="submit">{copy.createSeries}</button>
      </form>
    </AdminShell>
  );
}
