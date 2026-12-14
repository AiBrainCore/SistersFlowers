"use client";

import { useState } from "react";

type Shot = {
  camera: string;
  durationMs: number;
  emotion: string;
  speaker: string;
  dialogueVi: string;
  subtitleEn: string;
  cueStartMs: number;
  cueEndMs: number;
  visualPrompt: string;
  referenceAssetId: string;
  notes: string;
};

type Scene = {
  title: string;
  dramaticPurpose: string;
  action: string;
  notes: string;
  shots: Shot[];
};

const emptyShot = (): Shot => ({
  camera: "medium",
  durationMs: 4000,
  emotion: "",
  speaker: "",
  dialogueVi: "",
  subtitleEn: "",
  cueStartMs: 0,
  cueEndMs: 2000,
  visualPrompt: "",
  referenceAssetId: "",
  notes: "",
});

export function ScriptWorkspaceEditor({
  action,
  seriesId,
  episodeId,
  initial,
  labels,
}: {
  action: (formData: FormData) => void | Promise<void>;
  seriesId: string;
  episodeId: string;
  initial: { notes: string; scenes: Scene[] };
  labels: Record<string, string>;
}) {
  const [notes, setNotes] = useState(initial.notes);
  const [scenes, setScenes] = useState<Scene[]>(
    initial.scenes.length
      ? initial.scenes
      : [{ title: "", dramaticPurpose: "", action: "", notes: "", shots: [emptyShot()] }],
  );

  function updateScene(index: number, patch: Partial<Scene>) {
    setScenes((current) => current.map((scene, sceneIndex) => (sceneIndex === index ? { ...scene, ...patch } : scene)));
  }

  function updateShot(sceneIndex: number, shotIndex: number, patch: Partial<Shot>) {
    setScenes((current) =>
      current.map((scene, index) =>
        index === sceneIndex
          ? { ...scene, shots: scene.shots.map((shot, inner) => (inner === shotIndex ? { ...shot, ...patch } : shot)) }
          : scene,
      ),
    );
  }

  return (
    <form action={action} className="admin-animation-stack">
      <input type="hidden" name="seriesId" value={seriesId} />
      <input type="hidden" name="episodeId" value={episodeId} />
      <input type="hidden" name="payload" value={JSON.stringify({ notes, scenes })} />
      <label className="admin-field">
        <span>{labels.notes}</span>
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      {scenes.map((scene, sceneIndex) => (
        <fieldset key={sceneIndex} className="admin-animation-stack">
          <label className="admin-field">
            <span>{labels.sceneTitle}</span>
            <input value={scene.title} onChange={(event) => updateScene(sceneIndex, { title: event.target.value })} />
          </label>
          <label className="admin-field">
            <span>{labels.dramaticPurpose}</span>
            <input value={scene.dramaticPurpose} onChange={(event) => updateScene(sceneIndex, { dramaticPurpose: event.target.value })} />
          </label>
          <label className="admin-field">
            <span>{labels.action}</span>
            <textarea value={scene.action} onChange={(event) => updateScene(sceneIndex, { action: event.target.value })} />
          </label>
          {scene.shots.map((shot, shotIndex) => (
            <div key={shotIndex} className="admin-animation-grid">
              <label className="admin-field">
                <span>{labels.camera}</span>
                <select value={shot.camera} onChange={(event) => updateShot(sceneIndex, shotIndex, { camera: event.target.value })}>
                  <option value="wide">{labels.cameraWide}</option>
                  <option value="medium">{labels.cameraMedium}</option>
                  <option value="close">{labels.cameraClose}</option>
                  <option value="insert">{labels.cameraInsert}</option>
                </select>
              </label>
              <label className="admin-field">
                <span>{labels.durationMs}</span>
                <input type="number" value={shot.durationMs} onChange={(event) => updateShot(sceneIndex, shotIndex, { durationMs: Number(event.target.value) })} />
              </label>
              <label className="admin-field">
                <span>{labels.emotion}</span>
                <input value={shot.emotion} onChange={(event) => updateShot(sceneIndex, shotIndex, { emotion: event.target.value })} />
              </label>
              <label className="admin-field">
                <span>{labels.speaker}</span>
                <input value={shot.speaker} onChange={(event) => updateShot(sceneIndex, shotIndex, { speaker: event.target.value })} />
              </label>
              <label className="admin-field">
                <span>{labels.dialogueVi}</span>
                <textarea value={shot.dialogueVi} onChange={(event) => updateShot(sceneIndex, shotIndex, { dialogueVi: event.target.value })} />
              </label>
              <label className="admin-field">
                <span>{labels.subtitleEn}</span>
                <textarea value={shot.subtitleEn} onChange={(event) => updateShot(sceneIndex, shotIndex, { subtitleEn: event.target.value })} />
              </label>
              <label className="admin-field">
                <span>{labels.cueStart}</span>
                <input type="number" value={shot.cueStartMs} onChange={(event) => updateShot(sceneIndex, shotIndex, { cueStartMs: Number(event.target.value) })} />
              </label>
              <label className="admin-field">
                <span>{labels.cueEnd}</span>
                <input type="number" value={shot.cueEndMs} onChange={(event) => updateShot(sceneIndex, shotIndex, { cueEndMs: Number(event.target.value) })} />
              </label>
              <label className="admin-field">
                <span>{labels.visualPrompt}</span>
                <textarea value={shot.visualPrompt} onChange={(event) => updateShot(sceneIndex, shotIndex, { visualPrompt: event.target.value })} />
              </label>
              <label className="admin-field">
                <span>{labels.referenceAsset}</span>
                <input value={shot.referenceAssetId} onChange={(event) => updateShot(sceneIndex, shotIndex, { referenceAssetId: event.target.value })} />
              </label>
            </div>
          ))}
          <button
            className="admin-btn secondary"
            type="button"
            onClick={() => updateScene(sceneIndex, { shots: [...scene.shots, emptyShot()] })}
          >
            {labels.addShot}
          </button>
        </fieldset>
      ))}
      <button
        className="admin-btn secondary"
        type="button"
        onClick={() => setScenes((current) => [...current, { title: "", dramaticPurpose: "", action: "", notes: "", shots: [emptyShot()] }])}
      >
        {labels.addScene}
      </button>
      <button className="admin-btn" type="submit">{labels.saveDraft}</button>
    </form>
  );
}

export function StoryboardEditor({
  action,
  seriesId,
  episodeId,
  initial,
  labels,
}: {
  action: (formData: FormData) => void | Promise<void>;
  seriesId: string;
  episodeId: string;
  initial: Array<{
    sceneTitle: string;
    camera: string;
    durationMs: number;
    visualPrompt: string;
    referenceAssetId: string;
    notes: string;
  }>;
  labels: Record<string, string>;
}) {
  const [frames, setFrames] = useState(
    initial.length
      ? initial
      : [{ sceneTitle: "", camera: "medium", durationMs: 4000, visualPrompt: "", referenceAssetId: "", notes: "" }],
  );

  return (
    <form action={action} className="admin-animation-stack">
      <input type="hidden" name="seriesId" value={seriesId} />
      <input type="hidden" name="episodeId" value={episodeId} />
      <input type="hidden" name="payload" value={JSON.stringify({ frames })} />
      {frames.map((frame, index) => (
        <fieldset key={index} className="admin-animation-stack">
          <label className="admin-field">
            <span>{labels.sceneTitle}</span>
            <input
              value={frame.sceneTitle}
              onChange={(event) => setFrames((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, sceneTitle: event.target.value } : row)))}
            />
          </label>
          <label className="admin-field">
            <span>{labels.camera}</span>
            <select
              value={frame.camera}
              onChange={(event) => setFrames((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, camera: event.target.value } : row)))}
            >
              <option value="wide">{labels.cameraWide}</option>
              <option value="medium">{labels.cameraMedium}</option>
              <option value="close">{labels.cameraClose}</option>
              <option value="insert">{labels.cameraInsert}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{labels.durationMs}</span>
            <input
              type="number"
              value={frame.durationMs}
              onChange={(event) => setFrames((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, durationMs: Number(event.target.value) } : row)))}
            />
          </label>
          <label className="admin-field">
            <span>{labels.visualPrompt}</span>
            <textarea
              value={frame.visualPrompt}
              onChange={(event) => setFrames((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, visualPrompt: event.target.value } : row)))}
            />
          </label>
          <label className="admin-field">
            <span>{labels.referenceAsset}</span>
            <input
              value={frame.referenceAssetId}
              onChange={(event) => setFrames((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, referenceAssetId: event.target.value } : row)))}
            />
          </label>
          {frame.referenceAssetId ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/admin/animation/assets/${frame.referenceAssetId}`}
                alt={labels.storyboardFrame}
                className="admin-animation-frame"
              />
            </>
          ) : null}
          <label className="admin-field">
            <span>{labels.notes}</span>
            <input
              value={frame.notes}
              onChange={(event) => setFrames((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, notes: event.target.value } : row)))}
            />
          </label>
        </fieldset>
      ))}
      <button
        className="admin-btn secondary"
        type="button"
        onClick={() => setFrames((current) => [...current, { sceneTitle: "", camera: "medium", durationMs: 4000, visualPrompt: "", referenceAssetId: "", notes: "" }])}
      >
        {labels.addShot}
      </button>
      <button className="admin-btn" type="submit">{labels.saveDraft}</button>
    </form>
  );
}
