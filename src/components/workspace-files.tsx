"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Download, FileJson, LoaderCircle, Upload, X } from "lucide-react";
import type { Deck } from "@/lib/deck";
import { parseWorkspaceFile, serializeWorkspace } from "@/lib/workspace-file";

type Props = {
  deck: Deck | null;
  onImport: (deck: Deck) => void;
};

export function WorkspaceFiles({ deck, onImport }: Props) {
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<{ deck: Deck; filename: string } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestRef = useRef(0);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (pending && !dialog?.open) dialog?.showModal();
    if (!pending && dialog?.open) dialog.close();
  }, [pending]);

  useEffect(() => {
    if (!feedback || feedback.error) return;
    const timer = window.setTimeout(() => setFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  useEffect(() => () => { requestRef.current += 1; }, []);

  const exportWorkspace = () => {
    if (!deck) return;
    let url: string | undefined;
    try {
      const blob = new Blob([serializeWorkspace(deck)], { type: "application/json;charset=utf-8" });
      url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "frame-workspace.json";
      document.body.append(link);
      link.click();
      link.remove();
      setFeedback({ text: "Workspace export started.", error: false });
    } catch {
      setFeedback({ text: "Couldn’t export your workspace. Please try again.", error: true });
    } finally {
      // Keep the object URL alive until the browser has started the download.
      const downloadUrl = url;
      if (downloadUrl) window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    }
  };

  const readWorkspace = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = ""; // Allow retrying the same file, including after a failed import.
    if (!file) return;
    const request = ++requestRef.current;
    setReading(true);
    setFeedback(null);
    let text: string;
    try {
      text = await file.text();
    } catch {
      if (request === requestRef.current) {
        setReading(false);
        setFeedback({ text: "Couldn’t read this file. Please choose it again.", error: true });
      }
      return;
    }
    if (request !== requestRef.current) return;
    try {
      setPending({ deck: parseWorkspaceFile(text), filename: file.name });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "This isn’t a valid Frame workspace.", error: true });
    } finally {
      setReading(false);
    }
  };

  const confirmImport = () => {
    if (!pending) return;
    onImport(pending.deck);
    setPending(null);
    setFeedback({ text: `Imported ${pending.deck.slides.length} ${pending.deck.slides.length === 1 ? "frame" : "frames"}.`, error: false });
  };

  return (
    <div className="workspace-files">
      <div className="workspace-file-actions" role="group" aria-label="Workspace files">
        <button className="file-action" onClick={() => fileInputRef.current?.click()} disabled={!deck || reading} aria-label="Import workspace" title="Import workspace">
          {reading ? <LoaderCircle className="file-loading" size={16} /> : <Download size={16} />}<span>Import</span>
        </button>
        <button className="file-action" onClick={exportWorkspace} disabled={!deck} aria-label="Export workspace" title="Export workspace"><Upload size={16} /><span>Export</span></button>
      </div>
      <input ref={fileInputRef} type="file" accept=".json,application/json" hidden aria-label="Workspace JSON file" onChange={readWorkspace} />

      {feedback && !pending && <div className={`file-feedback${feedback.error ? " is-error" : ""}`} role={feedback.error ? "alert" : "status"}>
        <span>{feedback.text}</span><button aria-label="Dismiss workspace notification" onClick={() => setFeedback(null)}><X size={14} /></button>
      </div>}

      <dialog ref={dialogRef} className="workspace-import-dialog" aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={() => setPending(null)} onClose={() => setPending(null)}>
        {pending && <>
          <div className="import-dialog-heading"><div className="import-dialog-icon"><Download size={21} /></div><button className="dialog-close" aria-label="Cancel workspace import" onClick={() => setPending(null)}><X size={18} /></button></div>
          <h2 id={titleId}>Import workspace?</h2>
          <p id={descriptionId}>This will replace the {deck?.slides.length ?? 0} {(deck?.slides.length ?? 0) === 1 ? "frame" : "frames"} in your current workspace.</p>
          <div className="import-file-summary"><FileJson size={25} /><div><strong>{pending.filename}</strong><span>{pending.deck.slides.length} {pending.deck.slides.length === 1 ? "frame" : "frames"} <b>·</b> {pending.deck.theme === "system" ? "System" : pending.deck.theme === "dark" ? "Dark" : "Light"} theme</span></div></div>
          <button className="import-backup" onClick={exportWorkspace}><Upload size={14} />Export current workspace first</button>
          {feedback && <div className={`import-dialog-feedback${feedback.error ? " is-error" : ""}`} role={feedback.error ? "alert" : "status"}>{feedback.text}</div>}
          <div className="import-dialog-actions"><button className="dialog-cancel" onClick={() => setPending(null)} autoFocus>Cancel</button><button className="dialog-confirm" onClick={confirmImport}>Import workspace</button></div>
        </>}
      </dialog>
    </div>
  );
}
