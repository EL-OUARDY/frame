"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { AlignVerticalJustifyCenter, Download, FileJson, LoaderCircle, Minus, Monitor, Moon, PanelBottom, PanelLeft, Plus, Settings2, Sun, Upload, X } from "lucide-react";
import { DEFAULT_FONT_SIZE, DEFAULT_FRAME_LAYOUT, MAX_FONT_SIZE, MIN_FONT_SIZE, type Deck, type FrameLayout, type Theme } from "@/lib/deck";
import { parseWorkspaceFile, serializeWorkspace } from "@/lib/workspace-file";
import { WorkspaceToast } from "./workspace-toast";

type Props = {
  deck: Deck | null;
  onImport: (deck: Deck) => void;
  onThemeChange: (theme: Theme) => void;
  onCenterPreviewChange: (centered: boolean) => void;
  onFrameLayoutChange: (layout: FrameLayout) => void;
  onDefaultFontSizeChange: (fontSize: number) => void;
};

const themes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

const layouts = [
  { value: "bottom", label: "Bottom", icon: PanelBottom },
  { value: "left", label: "Left", icon: PanelLeft },
] as const;

export function WorkspaceMenu({ deck, onImport, onThemeChange, onCenterPreviewChange, onFrameLayoutChange, onDefaultFontSizeChange }: Props) {
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<{ deck: Deck; filename: string } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestRef = useRef(0);
  const titleId = useId();
  const descriptionId = useId();
  const menuId = useId();
  const defaultFontSize = deck?.defaultFontSize ?? DEFAULT_FONT_SIZE;

  const closeMenu = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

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
    <div className="workspace-settings" ref={menuRef} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
      }
    }}>
      <button ref={triggerRef} className={`settings-trigger${open ? " is-open" : ""}`} onClick={() => { setFeedback(null); setOpen(!open); }} aria-label="Workspace settings" title="Workspace settings" aria-expanded={open} aria-controls={menuId}>
        {reading ? <LoaderCircle className="file-loading" size={18} /> : <Settings2 size={18} />}
      </button>
      {open && <div className="workspace-menu" id={menuId} role="group" aria-label="Workspace options">
        <p className="workspace-menu-label">WORKSPACE</p>
        <div className="workspace-transfer-actions">
          <button className="workspace-menu-action" onClick={() => { closeMenu(); fileInputRef.current?.click(); }} disabled={!deck || reading} aria-label="Import workspace">
            <Download size={16} /><span>Import</span>
          </button>
          <button className="workspace-menu-action" onClick={() => { closeMenu(); exportWorkspace(); }} disabled={!deck} aria-label="Export workspace"><Upload size={16} /><span>Export</span></button>
        </div>
        <div className="workspace-menu-appearance">
          <p className="workspace-menu-label">VIEW</p>
          <button className="workspace-menu-action workspace-menu-toggle" role="switch" aria-label="Center preview vertically" aria-checked={deck?.centerPreview ?? false} disabled={!deck} onClick={() => onCenterPreviewChange(!deck?.centerPreview)}>
            <AlignVerticalJustifyCenter size={16} /><span>Center vertically</span><span className="settings-switch" aria-hidden="true" />
          </button>
        </div>
        <div className="workspace-menu-appearance">
          <p className="workspace-menu-label">DEFAULT FONT SIZE</p>
          <div className="workspace-font-size">
            <span>For new frames</span>
            <div className="font-controls" role="group" aria-label="Default font size">
              <button aria-label="Decrease default font size" disabled={!deck || defaultFontSize <= MIN_FONT_SIZE} onClick={() => onDefaultFontSizeChange(Math.max(MIN_FONT_SIZE, defaultFontSize - 2))}><Minus size={15} /></button>
              <output aria-label="Default font size value">{defaultFontSize}<span>px</span></output>
              <button aria-label="Increase default font size" disabled={!deck || defaultFontSize >= MAX_FONT_SIZE} onClick={() => onDefaultFontSizeChange(Math.min(MAX_FONT_SIZE, defaultFontSize + 2))}><Plus size={15} /></button>
            </div>
          </div>
        </div>
        <div className="workspace-menu-appearance">
          <p className="workspace-menu-label">FRAME LAYOUT</p>
          <div className="workspace-theme-options workspace-layout-options" role="group" aria-label="Frame layout">
            {layouts.map(({ value, label, icon: Icon }) => <button key={value} className="workspace-theme-option" disabled={!deck} aria-label={`${label} frame layout`} aria-pressed={(deck?.frameLayout ?? DEFAULT_FRAME_LAYOUT) === value} onClick={() => { onFrameLayoutChange(value); closeMenu(); }}><Icon size={18} /><span>{label}</span></button>)}
          </div>
        </div>
        <div className="workspace-menu-appearance">
          <p className="workspace-menu-label">THEME</p>
          <div className="workspace-theme-options" role="group" aria-label="Theme">
            {themes.map(({ value, label, icon: Icon }) => <button key={value} className="workspace-theme-option" disabled={!deck} aria-label={`${label} theme`} aria-pressed={deck?.theme === value} onClick={() => { onThemeChange(value); closeMenu(); }}><Icon size={16} /><span>{label}</span></button>)}
          </div>
        </div>
      </div>}
      <input ref={fileInputRef} type="file" accept=".json,application/json" hidden aria-label="Workspace JSON file" onChange={readWorkspace} />

      {feedback && !pending && <WorkspaceToast className={`file-feedback${feedback.error ? " is-error" : ""}`} role={feedback.error ? "alert" : "status"}>
        <span>{feedback.text}</span><button aria-label="Dismiss workspace notification" onClick={() => setFeedback(null)}><X size={14} /></button>
      </WorkspaceToast>}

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
