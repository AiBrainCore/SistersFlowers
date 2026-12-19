import { prisma } from "@/lib/db";

export const EPISODE_STAGES = [
  { id: "story", labelKey: "stageStory", href: "script" },
  { id: "scenes", labelKey: "stageScenes", href: "storyboard" },
  { id: "visuals", labelKey: "stageVisuals", href: "references" },
  { id: "animation", labelKey: "stageAnimation", href: "media" },
  { id: "voices", labelKey: "stageVoices", href: "voices" },
  { id: "final", labelKey: "stageFinal", href: "" },
  { id: "publish", labelKey: "stagePublish", href: "publish" },
] as const;

export type EpisodeStageId = (typeof EPISODE_STAGES)[number]["id"];

export type EpisodeHumanStatus = "planned" | "working_draft" | "in_production" | "ready_for_review" | "completed";

function mapProductionToStage(status: string, currentStep: string): EpisodeStageId {
  if (status === "completed") return "publish";
  if (status === "awaiting_timeline_approval" || currentStep === "qa" || currentStep === "compose") return "final";
  if (status.startsWith("awaiting_voice") || currentStep === "voices" || currentStep === "subtitles") return "voices";
  if (status.startsWith("awaiting_shot") || currentStep === "shots") return "animation";
  if (status === "awaiting_reference") return "visuals";
  if (status === "awaiting_storyboard" || currentStep === "storyboard") return "scenes";
  return "story";
}

export function humanStatusFromEpisodeRow(episode: {
  currentScriptVersion: number;
  productions: Array<{ status: string }>;
  scripts: Array<{ status: string }>;
}): EpisodeHumanStatus {
  const production = episode.productions[0];
  const hasScript = episode.currentScriptVersion > 0 || episode.scripts.length > 0;
  const scriptApproved = episode.scripts[0]?.status === "approved";
  if (production?.status === "completed") return "completed";
  if (production && production.status !== "awaiting_script") return "in_production";
  if (hasScript && !scriptApproved) return "working_draft";
  if (scriptApproved) return "ready_for_review";
  if (hasScript) return "working_draft";
  return "planned";
}

export async function episodeWorkspaceSnapshot(seriesId: string, episodeId: string) {
  const episode = await prisma.animEpisode.findUnique({
    where: { id: episodeId },
    include: {
      season: true,
      productions: { orderBy: { createdAt: "desc" }, take: 1 },
      scripts: { orderBy: { version: "desc" }, take: 1 },
      timelines: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!episode || episode.season.seriesId !== seriesId) return null;

  const creativeScript = await prisma.animCreativeRevision.findFirst({
    where: { seriesId, scope: "episode_script", targetId: episodeId },
    orderBy: { createdAt: "desc" },
  });
  const production = episode.productions[0];
  const hasScript = Boolean(creativeScript || episode.scripts[0] || episode.currentScriptVersion > 0);
  const scriptApproved = creativeScript?.canonState === "canon" || creativeScript?.status === "approved"
    || episode.scripts[0]?.status === "approved";
  const hasTimeline = Boolean(episode.timelines[0]);
  const completed = production?.status === "completed";

  let humanStatus: EpisodeHumanStatus = "planned";
  if (completed) humanStatus = "completed";
  else if (production && production.status !== "awaiting_script") humanStatus = "in_production";
  else if (hasScript && !scriptApproved) humanStatus = "working_draft";
  else if (scriptApproved && !completed) humanStatus = "ready_for_review";
  else if (hasScript) humanStatus = "working_draft";

  const currentStage = production
    ? mapProductionToStage(production.status, production.currentStep)
    : hasScript
      ? "story"
      : "story";

  const stageIndex = Math.max(0, EPISODE_STAGES.findIndex((stage) => stage.id === currentStage));
  const stages = EPISODE_STAGES.map((stage, index) => {
    let state: "done" | "current" | "blocked" | "upcoming" = "upcoming";
    if (completed || index < stageIndex) state = "done";
    else if (index === stageIndex) state = "current";
    else if (index === stageIndex + 1 && !hasScript && stage.id !== "story") state = "blocked";
    return {
      id: stage.id,
      labelKey: stage.labelKey,
      href: stage.href,
      state,
      paid: stage.id === "animation" || stage.id === "voices",
    };
  });

  let nextActionKey = "nextReviewScript";
  if (!hasScript) nextActionKey = "nextWriteScript";
  else if (currentStage === "scenes") nextActionKey = "nextReviewScenes";
  else if (currentStage === "visuals") nextActionKey = "nextChooseVisuals";
  else if (currentStage === "animation") nextActionKey = "nextCreateAnimation";
  else if (currentStage === "voices") nextActionKey = "nextReviewVoices";
  else if (currentStage === "final") nextActionKey = "nextReviewFinal";
  else if (currentStage === "publish") nextActionKey = "nextPublishLater";
  else if (hasScript) nextActionKey = "nextReviewScript";

  return {
    episode,
    humanStatus,
    currentStage,
    stageIndex: stageIndex + 1,
    stageCount: EPISODE_STAGES.length,
    stages,
    nextActionKey,
    hasScript,
    scriptApproved,
    hasTimeline,
    completed,
    productionStatus: production?.status || "",
  };
}

export async function seriesContinueSnapshot(seriesId: string) {
  const season = await prisma.animSeason.findFirst({
    where: { seriesId },
    orderBy: { number: "asc" },
    include: {
      episodes: {
        orderBy: { number: "asc" },
        include: {
          productions: { orderBy: { createdAt: "desc" }, take: 1 },
          scripts: { orderBy: { version: "desc" }, take: 1 },
        },
      },
    },
  });
  if (!season) return null;
  const working = season.episodes.find((episode) => {
    const production = episode.productions[0];
    if (production && production.status !== "completed" && production.status !== "awaiting_script") return true;
    return episode.currentScriptVersion > 0 || episode.scripts.length > 0;
  }) || season.episodes[0];
  if (!working) return null;
  const snapshot = await episodeWorkspaceSnapshot(seriesId, working.id);
  return snapshot;
}
