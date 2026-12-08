import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { getCardCalibration } from "@/lib/cards/calibration";
import { getAdminT } from "@/lib/admin-locale";
import { CardCalibrateForm } from "@/components/admin/card-calibrate-form";

export default async function AdminCardCalibratePage() {
  const { locale, t } = await getAdminT();
  const calibration = await getCardCalibration();
  const c = t.cards;

  return (
    <AdminShell title={c.calibrateTitle} section="cards">
      <p style={{ maxWidth: 720, color: "#5c574f", lineHeight: 1.6 }}>
        {c.calibrateIntro}
      </p>
      <p style={{ marginBottom: 16 }}>
        <Link href="/admin/cards" className="admin-btn secondary admin-btn-sm">
          {c.backToCards}
        </Link>
      </p>
      <CardCalibrateForm
        locale={locale}
        initial={calibration}
        labels={{
          printerKey: c.printerKey,
          hostKey: c.hostKey,
          gapWidthMm: c.gapWidthMm,
          outerMarginMm: c.outerMarginMm,
          gapSafetyMm: c.gapSafetyMm,
          pass1OffsetXMm: c.pass1OffsetXMm,
          pass1OffsetYMm: c.pass1OffsetYMm,
          pass2OffsetXMm: c.pass2OffsetXMm,
          pass2OffsetYMm: c.pass2OffsetYMm,
          notes: c.notes,
          save: t.common.save,
          saved: t.common.saved,
          downloadCal: c.downloadCal,
          generating: c.generating,
          physicalNote: c.physicalNote,
        }}
      />
    </AdminShell>
  );
}
