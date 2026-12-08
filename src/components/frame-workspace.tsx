"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, ChevronDown, Eye, Minus, Monitor, Moon, Palette, PenLine, Plus, Sun, X } from "lucide-react";
import { gsap } from "gsap";
import { Markdown } from "./markdown";
import { WorkspaceFiles } from "./workspace-files";
import {
  addSlide, createDeck, initialSlideCount, MAX_FONT_SIZE, MIN_FONT_SIZE,
  parseDeck, removeSlide, restoreDeletedSlide, selectSlide, STORAGE_KEY, updateSlide,
  type Deck, type Theme,
} from "@/lib/deck";

type Mode = "edit" | "preview";
const themes = [
  { value: "light", label: "Light", description: "Catppuccin Latte", icon: Sun },
  { value: "dark", label: "Dark", description: "Catppuccin Mocha", icon: Moon },
  { value: "system", label: "System", description: "Follow your device", icon: Monitor },
] as const;

function FrameMark({ small = false }: { small?: boolean }) {
  return <svg className={small ? "frame-mark small" : "frame-mark"} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <path d="M14 6H6v9M26 6h8v9M6 25v9h8M34 25v9h-8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    <rect x="17" y="17" width="6" height="6" rx="1.5" fill="currentColor" />
  </svg>;
}

export function FrameWorkspace() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [mode, setMode] = useState<Mode>("preview");
  const [themeOpen, setThemeOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [deleted, setDeleted] = useState<{ deck: Deck; label: string; replacementId?: string } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);
  const focusSelectedRef = useRef(false);
  const activeIndex = deck ? Math.max(0, deck.slides.findIndex((slide) => slide.id === deck.activeId)) : 0;
  const active = deck?.slides[activeIndex];
  const hasContent = !!active?.content.trim();
  const count = deck?.slides.length ?? 6;
  const number = (value: number) => String(value).padStart(2, "0");

  useEffect(() => {
    let restored: Deck | null = null;
    try { restored = parseDeck(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); }
    catch { /* A fresh workspace remains usable when storage is unavailable. */ }
    setDeck(restored ?? createDeck(initialSlideCount(stripRef.current?.clientWidth ?? window.innerWidth - 64, window.matchMedia("(max-width: 700px)").matches)));
  }, []);

  useEffect(() => {
    if (!deck) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(deck)); setSaveError(false); }
    catch { setSaveError(true); }
  }, [deck]);

  useEffect(() => {
    if (!deck) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      document.documentElement.dataset.theme = deck.theme === "system" ? (media.matches ? "dark" : "light") : deck.theme;
    };
    applyTheme();
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [deck?.theme, !!deck]); // Theme changes do not need to follow keystrokes.

  useEffect(() => {
    if (!themeOpen) return;
    const close = (event: PointerEvent) => {
      if (!themeRef.current?.contains(event.target as Node)) setThemeOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setThemeOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [themeOpen]);

  useEffect(() => {
    if (!deleted) return;
    const timer = window.setTimeout(() => setDeleted(null), 6000);
    return () => window.clearTimeout(timer);
  }, [deleted]);

  useEffect(() => {
    if (active && !active.content.trim()) setMode(activeIndex === 0 ? "preview" : "edit");
    // Only a selection change chooses a mode; clearing text while editing must not.
  }, [active?.id, activeIndex]);

  useEffect(() => {
    if (!deck || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = gsap.fromTo(contentRef.current, { opacity: 0, y: 9 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out", clearProps: "all" });
    return () => { animation.revert(); };
  }, [active?.id, mode, !!deck]);

  useEffect(() => {
    if (mode === "edit") editorRef.current?.focus();
    if (active) {
      const card = Array.from(stripRef.current?.querySelectorAll<HTMLElement>("[data-slide-id]") ?? []).find((item) => item.dataset.slideId === active.id);
      card?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest", inline: "nearest" });
      if (focusSelectedRef.current) {
        if (mode !== "edit") card?.querySelector<HTMLButtonElement>(".slide-select")?.focus({ preventScroll: true });
        focusSelectedRef.current = false;
      }
    }
  }, [active?.id, mode]);

  const mutate = useCallback((operation: (current: Deck) => Deck) => {
    setDeck((current) => current ? operation(current) : current);
  }, []);

  const selectFrame = useCallback((id: string) => {
    const index = deck?.slides.findIndex((slide) => slide.id === id) ?? -1;
    if (!deck || index < 0) return;
    if (!deck.slides[index].content.trim()) setMode(index === 0 ? "preview" : "edit");
    mutate((current) => selectSlide(current, id));
  }, [deck, mutate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.target as HTMLElement).closest("dialog")) return;
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        setMode((current) => current === "edit" ? "preview" : "edit");
        return;
      }
      const target = event.target as HTMLElement;
      if (target.closest("textarea, input, select, [contenteditable=true]") || themeOpen) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (target.closest(".preview-scroll")) return;
      if (mode === "preview" && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        focusSelectedRef.current = !!target.closest(".slide-select");
        if (deck) {
          const next = Math.max(0, Math.min(deck.slides.length - 1, activeIndex + (event.key === "ArrowRight" ? 1 : -1)));
          selectFrame(deck.slides[next].id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, deck, activeIndex, selectFrame, themeOpen]);

  const changeTheme = (theme: Theme) => { mutate((current) => ({ ...current, theme })); setThemeOpen(false); };
  const importWorkspace = (next: Deck) => {
    const index = next.slides.findIndex((slide) => slide.id === next.activeId);
    setDeleted(null);
    setThemeOpen(false);
    focusSelectedRef.current = false;
    setDeck(next);
    setMode(index > 0 && !next.slides[index].content.trim() ? "edit" : "preview");
  };
  const addFrame = () => { mutate(addSlide); setMode("edit"); };
  const deleteFrame = (id: string, index: number) => {
    if (!deck) return;
    const next = removeSlide(deck, id);
    setDeleted({ deck, label: `Frame ${number(index + 1)} deleted`, replacementId: deck.slides.length === 1 ? next.activeId : undefined });
    setDeck(next);
  };
  const undoDelete = () => {
    if (!deleted) return;
    mutate((current) => restoreDeletedSlide(current, deleted.deck, deleted.replacementId));
    setDeleted(null);
  };

  return (
    <div className="workspace">
      <header className="app-header flex items-center justify-between">
        <div className="brand-group flex items-center">
          <a className="brand flex items-center" href="/" aria-label="Frame home"><FrameMark small /><span>frame<span className="brand-dot">.</span></span></a>
          <span className="brand-divider" />
          <span className="brand-tagline">a little space for your ideas</span>
        </div>
        <div className="header-actions flex items-center">
          <span className={`save-status ${saveError ? "save-error" : ""}`} role="status">
            {saveError ? "Not saved · storage unavailable" : <><Check size={13} strokeWidth={1.8} /><span>Saved on this device</span></>}
          </span>
          <WorkspaceFiles deck={deck} onImport={importWorkspace} />
          <div className="theme-control" ref={themeRef}>
            <button className={`theme-trigger ${themeOpen ? "is-open" : ""}`} onClick={() => setThemeOpen(!themeOpen)} aria-label="Change theme" aria-expanded={themeOpen} aria-controls="theme-options" title="Change theme">
              <Palette size={17} /><span className="theme-trigger-label">Theme</span><ChevronDown size={12} />
            </button>
            {themeOpen && <div className="theme-menu" id="theme-options" role="group" aria-label="Appearance">
              <p className="menu-label">APPEARANCE</p>
              {themes.map(({ value, label, description, icon: Icon }) => <button key={value} aria-pressed={deck?.theme === value} onClick={() => changeTheme(value)} className="theme-option">
                <Icon size={17} /><span><strong>{label}</strong><small>{description}</small></span>{deck?.theme === value && <Check className="theme-check" size={15} />}
              </button>)}
              <div className="theme-swatches" aria-hidden="true"><i /><i /><i /><i /><i /><span>Catppuccin</span></div>
            </div>}
          </div>
        </div>
      </header>

      <main className="workspace-main">
        <section className={`stage ${mode === "edit" ? "is-editing" : ""}`} aria-label={`Frame ${activeIndex + 1}`}>
          <div className="stage-topbar flex items-center justify-between">
            <div className="stage-label"><span className="stage-label-mark" />FRAME <span>{number(activeIndex + 1)}</span></div>
            <div className="mode-switch" role="group" aria-label="View mode">
              <button className={mode === "edit" ? "active" : ""} onClick={() => setMode("edit")} aria-pressed={mode === "edit"} aria-label="Edit frame" title="Edit frame (Ctrl/⌘ + Enter)"><PenLine size={15} /><span>Edit</span></button>
              <button className={mode === "preview" ? "active" : ""} onClick={() => setMode("preview")} aria-pressed={mode === "preview"} aria-label="Preview frame" title="Preview frame (Ctrl/⌘ + Enter)"><Eye size={16} /><span>Preview</span></button>
            </div>
          </div>

          <div className="stage-content" ref={contentRef}>
            {mode === "edit" ? <div className="editor-wrap">
              <textarea ref={editorRef} className="markdown-editor" aria-label="Frame Markdown" placeholder={"# Your next big idea\n\nStart with a thought. Make it yours."} value={active?.content ?? ""} onChange={(event) => { const content = event.target.value; if (active) mutate((current) => updateSlide(current, active.id, { content })); }} spellCheck={false} style={{ fontSize: `${active?.fontSize ?? 28}px` }} />
            </div> : hasContent || activeIndex > 0 ? <div className="preview-scroll" key={active?.id} tabIndex={0} aria-label="Frame preview"><div className="preview-content" style={{ "--slide-font-size": `${active?.fontSize ?? 28}px` } as CSSProperties}><Markdown content={active?.content ?? ""} /></div></div> : <div className="empty-canvas">
              <div className="empty-symbol"><FrameMark /></div>
              <p className="empty-eyebrow">A BLANK FRAME. A FRESH START.</p>
              <h1>Give your ideas<br /><span>a little space.</span></h1>
              <p className="empty-description">A thought, a story, a few lines of code.<br />Whatever’s on your mind, start here.</p>
              <button className="start-writing" onClick={() => setMode("edit")} disabled={!deck}><PenLine size={15} />Start writing</button>
            </div>}
          </div>

          <div className="stage-bottom-bar flex items-center justify-between">
            <span className="stage-caption">{mode === "edit" ? <><span className="markdown-badge">M↓</span>Markdown supported</> : hasContent || activeIndex > 0 ? "Preview" : "Your frame is ready when you are."}</span>
            {mode === "edit" ? <div className="font-controls" role="group" aria-label="Text size">
              <button aria-label="Decrease text size" title="Decrease text size" disabled={!active || active.fontSize <= MIN_FONT_SIZE} onClick={() => active && mutate((current) => updateSlide(current, active.id, { fontSize: active.fontSize - 2 }))}><Minus size={15} /></button>
              <output aria-label="Font size">{active?.fontSize ?? 28}<span>px</span></output>
              <button aria-label="Increase text size" title="Increase text size" disabled={!active || active.fontSize >= MAX_FONT_SIZE} onClick={() => active && mutate((current) => updateSlide(current, active.id, { fontSize: active.fontSize + 2 }))}><Plus size={15} /></button>
            </div> : <span className="stage-counter">{number(activeIndex + 1)}<span> / </span>{number(count)}</span>}
          </div>
          <span className="canvas-corner corner-tl" /><span className="canvas-corner corner-tr" /><span className="canvas-corner corner-bl" /><span className="canvas-corner corner-br" />
        </section>

        <section className="filmstrip-region" aria-label="Your frames">
          <div className="filmstrip-heading flex items-center justify-between"><h2>YOUR FRAMES <span>{number(count)}</span></h2><span className="filmstrip-hint">Select a frame to switch</span></div>
          <div className="filmstrip" ref={stripRef}>
            {(deck?.slides ?? []).map((slide, index) => <div className={`slide-card ${slide.id === active?.id ? "is-active" : ""}`} key={slide.id} data-slide-id={slide.id}>
              <div className="thumbnail-content" aria-hidden="true" inert>{slide.content.trim() ? <Markdown content={slide.content} thumbnail /> : <span className="thumbnail-empty"><Plus size={18} strokeWidth={1} /><span>Empty frame</span></span>}</div>
              <div className="card-footer" aria-hidden="true"><span>{number(index + 1)}</span><span className="active-indicator">{slide.id === active?.id ? "CURRENT" : ""}</span></div>
              <button className="slide-select" onClick={() => selectFrame(slide.id)} aria-label={`Select frame ${index + 1}${slide.content.trim() ? `: ${slide.content.replace(/[#*_`>]/g, "").split("\n")[0].slice(0, 60)}` : ": Empty frame"}`} aria-current={slide.id === active?.id ? "true" : undefined} />
              <button className="delete-frame" aria-label={`Delete frame ${index + 1}`} title={`Delete frame ${index + 1}`} onClick={() => deleteFrame(slide.id, index)}><X size={12} /></button>
            </div>)}
            {!deck && Array.from({ length: 6 }, (_, index) => <div className="slide-card skeleton-card" key={index} />)}
            <button className="add-frame" onClick={addFrame} disabled={!deck} aria-label="Add frame"><span className="add-symbol"><Plus size={21} strokeWidth={1.5} /></span><span>New frame</span></button>
          </div>
        </section>
      </main>

      <footer className="app-footer flex items-center justify-between"><span>Markdown workspace<span className="footer-dot">.</span></span><span className="keyboard-hint"><kbd>ctrl / ⌘</kbd><kbd>↵</kbd><span>to {mode === "edit" ? "preview" : "edit"}</span><i /><kbd>←</kbd><kbd>→</kbd><span>to navigate</span></span></footer>
      {deleted && <div className="undo-toast" role="status"><span>{deleted.label}</span><button onClick={undoDelete}>Undo</button><button aria-label="Dismiss notification" onClick={() => setDeleted(null)}><X size={14} /></button></div>}
    </div>
  );
}
