import { AdminShell } from "@/app/admin/_shell";
import { CanvaCardUpload } from "@/components/admin/canva-card-upload";
import { CardsWizard } from "@/components/admin/cards-wizard";
import { getCardCalibration } from "@/lib/cards/calibration";
import { getAdminT } from "@/lib/admin-locale";

export default async function AdminCardsPage() {
  const { locale, t } = await getAdminT();
  const calibration = await getCardCalibration();
  const c = t.cards;

  return (
    <AdminShell title={c.title} section="cards">
      <CanvaCardUpload
        labels={{
          canvaTitle: c.canvaTitle,
          canvaIntro: c.canvaIntro,
          canvaChoose: c.canvaChoose,
          canvaMode: c.canvaMode,
          canvaModeSingle: c.canvaModeSingle,
          canvaModeSingleHelp: c.canvaModeSingleHelp,
          canvaModeTwo: c.canvaModeTwo,
          canvaModeTwoHelp: c.canvaModeTwoHelp,
          canvaGap: c.canvaGap,
          canvaSwap: c.canvaSwap,
          canvaGenerate: c.canvaGenerate,
          canvaGenerating: c.canvaGenerating,
          canvaDownloadPass1: c.canvaDownloadPass1,
          canvaDownloadPass2: c.canvaDownloadPass2,
          canvaDownloadSingle: c.canvaDownloadSingle,
          canvaHint: c.canvaHint,
          canvaFlip: c.canvaFlip,
        }}
      />
      <p style={{ maxWidth: 720, color: "#5c574f", lineHeight: 1.6 }}>
        {c.intro}
      </p>
      <CardsWizard
        locale={locale}
        calibration={calibration}
        labels={{
          stepTemplate: c.stepTemplate,
          stepText: c.stepText,
          stepPreview: c.stepPreview,
          stepPrint: c.stepPrint,
          next: c.next,
          back: c.back,
          leftText: c.leftText,
          rightText: c.rightText,
          align: c.align,
          color: c.color,
          overflowTitle: c.overflowTitle,
          previewHint: c.previewHint,
          gapLabel: c.gapLabel,
          pass1Zone: c.pass1Zone,
          pass2Zone: c.pass2Zone,
          printIntro: c.printIntro,
          printPass1: c.printPass1,
          waitDry: c.waitDry,
          flipInstruct: c.flipInstruct,
          confirmFlip: c.confirmFlip,
          printPass2: c.printPass2,
          bothSent: c.bothSent,
          downloadPass1: c.downloadPass1,
          downloadPass2: c.downloadPass2,
          downloadBoth: c.downloadBoth,
          calibrateLink: c.calibrateLink,
          digitalNote: c.digitalNote,
          stageNote: c.stageNote,
          emptyOk: c.emptyOk,
          generating: c.generating,
          colorInk: c.colorInk,
          colorForest: c.colorForest,
          colorCrimson: c.colorCrimson,
          tagline: c.tagline,
          alignLeft: c.alignLeft,
          alignCenter: c.alignCenter,
          alignRight: c.alignRight,
        }}
      />
    </AdminShell>
  );
}
