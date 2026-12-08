"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Check, Eye, GalleryHorizontal, GripVertical, LoaderCircle, Minus, PenLine, Plus, WandSparkles, X } from "lucide-react";
import { gsap } from "gsap";
import { Markdown } from "./markdown";
import { WorkspaceMenu } from "./workspace-menu";
import { WorkspaceToast, WorkspaceToasts } from "./workspace-toast";
import { useFrameReorder } from "./use-frame-reorder";
import { useMarkdownFormatting } from "./use-markdown-formatting";
import { useWorkspaceLoading } from "./use-workspace-loading";
import { usePresentation } from "./use-presentation";
import { createPresentationControls } from "@/lib/presentation-keys";
import {
  addSlide, createDeck, DEFAULT_FRAME_LAYOUT, initialSlideCount, MAX_FONT_SIZE, MIN_FONT_SIZE, moveSlide,
  parseDeck, removeSlide, restoreDeletedSlide, selectSlide, STORAGE_KEY, updateSlide,
  type Deck, type Theme,
} from "@/lib/deck";

type Mode = "edit" | "preview";

function FrameMark({ small = false, loading = false }: { small?: boolean; loading?: boolean }) {
  return <svg className={`frame-mark${small ? " small" : ""}${loading ? " loader-logo" : ""}`} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    {["M14 6H6v9", "M26 6h8v9", "M34 25v9h-8", "M6 25v9h8"].map((d) => <path key={d} className={loading ? "loader-corner" : undefined} d={d} pathLength={1} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />)}
    <rect className={loading ? "loader-core" : undefined} x="17" y="17" width="6" height="6" rx="1.5" fill="currentColor" />
  </svg>;
}

export function FrameWorkspace() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const loadingPhase = useWorkspaceLoading(!!deck);
  const [mode, setMode] = useState<Mode>("preview");
  const [saveError, setSaveError] = useState(false);
  const [reorderMessage, setReorderMessage] = useState("");
  const [deleted, setDeleted] = useState<{ deck: Deck; label: string; replacementId?: string } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const presentationButtonRef = useRef<HTMLButtonElement>(null);
  const modeBeforePresentation = useRef<Mode>("preview");
  const wasPresenting = useRef(false);
  const presentation = usePresentation(stageRef);
  const { isPresenting, exit: exitPresentation } = presentation;
  const [presentationControls] = useState(createPresentationControls);
  const focusSelectedRef = useRef(false);
  const stageReadyRef = useRef(false);
  const focusReadyRef = useRef(false);
  const activeIndex = deck ? Math.max(0, deck.slides.findIndex((slide) => slide.id === deck.activeId)) : 0;
  const active = deck?.slides[activeIndex];
  const verticalFrames = (deck?.frameLayout ?? DEFAULT_FRAME_LAYOUT) === "left";
  const hasContent = !!active?.content.trim();
  const count = deck?.slides.length ?? 6;
  const number = (value: number) => String(value).padStart(2, "0");

  useEffect(() => {
    let restored: Deck | null = null;
    try { restored = parseDeck(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); }
    catch { /* A fresh workspace remains usable when storage is unavailable. */ }
    const strip = stripRef.current;
    const cardHeight = strip?.querySelector<HTMLElement>(".slide-card")?.offsetHeight ?? 120;
    const gap = strip ? parseFloat(getComputedStyle(strip).rowGap) || 16 : 16;
    const initialCount = DEFAULT_FRAME_LAYOUT === "left"
      ? Math.max(1, Math.floor(((strip?.clientHeight ?? window.innerHeight - 160) - cardHeight) / (cardHeight + gap)))
      : initialSlideCount(strip?.clientWidth ?? window.innerWidth - 64, window.matchMedia("(max-width: 700px)").matches);
    const next = restored ?? createDeck(initialCount);
    const index = next.slides.findIndex((slide) => slide.id === next.activeId);
    setMode(index > 0 && !next.slides[index].content.trim() ? "edit" : "preview");
    setDeck(next);
  }, []);

  useEffect(() => {
    if (!deck) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(deck)); setSaveError(false); }
    catch { setSaveError(true); }
  }, [deck]);

  useLayoutEffect(() => {
    if (!deck) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const root = document.documentElement;
    let transitionFrame = 0;
    const applyTheme = () => {
      const theme = deck.theme === "system" ? (media.matches ? "dark" : "light") : deck.theme;
      cancelAnimationFrame(transitionFrame);
      root.dataset.themeChanging = "";
      root.dataset.theme = theme;
      // Paint the whole palette together before restoring hover transitions.
      transitionFrame = requestAnimationFrame(() => {
        transitionFrame = requestAnimationFrame(() => { delete root.dataset.themeChanging; });
      });
    };
    applyTheme();
    media.addEventListener("change", applyTheme);
    return () => {
      media.removeEventListener("change", applyTheme);
      cancelAnimationFrame(transitionFrame);
      delete root.dataset.themeChanging;
    };
  }, [deck?.theme, !!deck]); // Theme changes do not need to follow keystrokes.

  useEffect(() => {
    if (!deleted) return;
    const timer = window.setTimeout(() => setDeleted(null), 6000);
    return () => window.clearTimeout(timer);
  }, [deleted]);

  useEffect(() => {
    if (active && !active.content.trim() && !isPresenting) setMode(activeIndex === 0 ? "preview" : "edit");
    // Only a selection change chooses a mode; editing or reordering must not.
  }, [active?.id]);

  useEffect(() => {
    presentationControls.reset();
    if (isPresenting) {
      wasPresenting.current = true;
      stageRef.current?.focus({ preventScroll: true });
    } else if (wasPresenting.current) {
      wasPresenting.current = false;
      setMode(modeBeforePresentation.current);
      presentationButtonRef.current?.focus({ preventScroll: true });
    }
  }, [isPresenting, presentationControls]);

  useEffect(() => { presentationControls.reset(); }, [mode, presentationControls]);

  useEffect(() => {
    if (!deck || loadingPhase !== "ready") return;
    if (!stageReadyRef.current) { stageReadyRef.current = true; return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = gsap.fromTo(contentRef.current, { opacity: 0, y: 9 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out", clearProps: "all" });
    return () => { animation.revert(); };
  }, [active?.id, mode, !!deck, loadingPhase]);

  useEffect(() => {
    const firstReveal = !focusReadyRef.current;
    if (mode === "edit" && loadingPhase === "ready") editorRef.current?.focus({ preventScroll: firstReveal });
    if (active && focusSelectedRef.current && loadingPhase === "ready") {
      const strip = stripRef.current;
      const card = Array.from(strip?.querySelectorAll<HTMLElement>("[data-slide-id]") ?? []).find((item) => item.dataset.slideId === active.id);
      if (mode !== "edit") card?.querySelector<HTMLButtonElement>(".slide-select")?.focus({ preventScroll: true });
      focusSelectedRef.current = false;
    }
    if (loadingPhase === "ready") focusReadyRef.current = true;
  }, [active?.id, mode, loadingPhase]);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (isPresenting) return;
    const card = Array.from(strip?.querySelectorAll<HTMLElement>("[data-slide-id]") ?? []).find((item) => item.dataset.slideId === active?.id);
    if (!strip || !card) return;
    // Scroll only the cards, including after restoring or changing the layout.
    if (verticalFrames) strip.scrollLeft = 0;
    else strip.scrollTop = 0;
    const bounds = strip.getBoundingClientRect();
    const selected = card.getBoundingClientRect();
    const start = verticalFrames ? selected.top - bounds.top : selected.left - bounds.left;
    const end = verticalFrames ? selected.bottom - bounds.bottom : selected.right - bounds.right;
    const offset = start < 2 ? start - 2 : end > -2 ? end + 2 : 0;
    const behavior = loadingPhase !== "ready" || !focusReadyRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    strip.scrollBy({ [verticalFrames ? "top" : "left"]: offset, behavior });
  }, [active?.id, mode, loadingPhase, verticalFrames, isPresenting]);

  const mutate = useCallback((operation: (current: Deck) => Deck) => {
    setDeck((current) => current ? operation(current) : current);
  }, []);

  const applyFormatting = useCallback((id: string, expectedContent: string, content: string) => {
    mutate((current) => current.activeId === id && current.slides.find((slide) => slide.id === id)?.content === expectedContent
      ? updateSlide(current, id, { content }) : current);
  }, [mutate]);
  const formatting = useMarkdownFormatting(active, mode, editorRef, applyFormatting);

  const reorderFrame = useCallback((id: string, toIndex: number) => {
    mutate((current) => moveSlide(current, id, toIndex));
    setReorderMessage(`Frame moved to position ${toIndex + 1}.`);
  }, [mutate]);
  const reorder = useFrameReorder(stripRef, reorderFrame, JSON.stringify(deck?.slides.map((slide) => slide.id) ?? []), verticalFrames ? "vertical" : "horizontal");
  const reorderWithKeyboard = (event: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const keys = verticalFrames ? ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
    if (!deck || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !keys.includes(event.key)) return;
    event.preventDefault();
    const index = deck.slides.findIndex((slide) => slide.id === id);
    const next = index + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1);
    if (index >= 0 && next >= 0 && next < deck.slides.length) {
      const trigger = event.currentTarget;
      reorderFrame(id, next);
      requestAnimationFrame(() => {
        trigger.focus({ preventScroll: true });
        trigger.closest(".slide-card")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    }
  };

  const selectFrame = useCallback((id: string) => {
    const index = deck?.slides.findIndex((slide) => slide.id === id) ?? -1;
    if (!deck || index < 0) return;
    if (!isPresenting && !deck.slides[index].content.trim()) setMode(index === 0 ? "preview" : "edit");
    mutate((current) => selectSlide(current, id));
  }, [deck, mutate, isPresenting]);

  useEffect(() => {
    const resetControls = () => presentationControls.reset();
    const movePresentation = (direction: -1 | 1) => {
      mutate((current) => {
        const index = current.slides.findIndex((slide) => slide.id === current.activeId);
        const next = Math.max(0, Math.min(current.slides.length - 1, index + direction));
        return selectSlide(current, current.slides[next].id);
      });
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (loadingPhase !== "ready") return;
      const target = event.target as HTMLElement;
      if (event.defaultPrevented || target.closest("dialog, .workspace-settings")) { resetControls(); return; }
      const editing = !!target.closest("textarea, input, select, [contenteditable=true]");
      if (isPresenting && mode === "preview" && !editing) {
        const direction = presentationControls.keydown(event);
        if (direction) { event.preventDefault(); movePresentation(direction); return; }
        if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) { event.preventDefault(); return; }
      } else resetControls();
      if (isPresenting && event.key === "Escape") {
        event.preventDefault();
        void exitPresentation();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        setMode((current) => current === "edit" ? "preview" : "edit");
        return;
      }
      if (editing) return;
      if (event.altKey || event.metaKey || event.shiftKey) return;
      if (!isPresenting && target.closest(".preview-scroll")) return;
      if (mode === "preview" && (["ArrowLeft", "ArrowRight"].includes(event.key) || verticalFrames && ["ArrowUp", "ArrowDown"].includes(event.key))) {
        event.preventDefault();
        focusSelectedRef.current = !isPresenting && !!target.closest(".slide-select");
        if (deck) {
          const backwards = ["ArrowLeft", "ArrowUp"].includes(event.key);
          const next = event.ctrlKey
            ? (backwards ? 0 : deck.slides.length - 1)
            : Math.max(0, Math.min(deck.slides.length - 1, activeIndex + (backwards ? -1 : 1)));
          selectFrame(deck.slides[next].id);
        }
      }
    };
    const onKeyUp = (event: globalThis.KeyboardEvent) => {
      if (!isPresenting || mode !== "preview" || loadingPhase !== "ready" || event.defaultPrevented || (event.target as HTMLElement).closest("textarea, input, select, [contenteditable=true], dialog, .workspace-settings")) { resetControls(); return; }
      const direction = presentationControls.keyup(event);
      if (direction) { event.preventDefault(); movePresentation(direction); }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", resetControls);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", resetControls);
    };
  }, [mode, deck, activeIndex, selectFrame, loadingPhase, verticalFrames, isPresenting, exitPresentation, presentationControls, mutate]);

  const startPresentation = async () => {
    modeBeforePresentation.current = mode;
    presentationControls.reset();
    setMode("preview");
    if (!await presentation.enter()) setMode(modeBeforePresentation.current);
  };

  const changeTheme = (theme: Theme) => { mutate((current) => ({ ...current, theme })); };
  const importWorkspace = (next: Deck) => {
    const index = next.slides.findIndex((slide) => slide.id === next.activeId);
    setDeleted(null);
    formatting.dismissFeedback();
    focusSelectedRef.current = false;
    setDeck(next);
    setMode(index > 0 && !next.slides[index].content.trim() ? "edit" : "preview");
  };
  const addFrame = () => { mutate(addSlide); setMode("edit"); };
  const deleteFrame = (id: string, index: number) => {
    if (!deck) return;
    formatting.dismissFeedback();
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
    <WorkspaceToasts>
    <div className="workspace-shell" data-loading-phase={loadingPhase} aria-busy={loadingPhase !== "ready"}>
    <div className="workspace workspace-content" data-frame-layout={deck?.frameLayout ?? DEFAULT_FRAME_LAYOUT} inert={loadingPhase !== "ready"} aria-hidden={loadingPhase !== "ready"}>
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
          <div className="workspace-actions">
            <button ref={presentationButtonRef} className="settings-trigger" aria-label="Present fullscreen" title="Present fullscreen · Esc to exit" disabled={!deck || presentation.isEntering} onClick={() => { void startPresentation(); }}><GalleryHorizontal size={19} /></button>
            <WorkspaceMenu deck={deck} onImport={importWorkspace} onThemeChange={changeTheme} onCenterPreviewChange={(centerPreview) => mutate((current) => ({ ...current, centerPreview }))} onFrameLayoutChange={(frameLayout) => mutate((current) => ({ ...current, frameLayout }))} onDefaultFontSizeChange={(defaultFontSize) => mutate((current) => ({ ...current, defaultFontSize }))} />
          </div>
        </div>
      </header>

      <main className="workspace-main">
        <section ref={stageRef} tabIndex={-1} className={`stage ${mode === "edit" ? "is-editing" : ""}`} aria-label={`Frame ${activeIndex + 1}`} data-presenting={isPresenting}>
          <div className="stage-topbar flex items-center justify-between">
            <div className="stage-label">FRAME <span>{number(activeIndex + 1)}</span></div>
            <div className="mode-switch" role="group" aria-label="View mode">
              <button className={mode === "edit" ? "active" : ""} onClick={() => setMode("edit")} aria-pressed={mode === "edit"} aria-label="Edit frame" title="Edit frame (Ctrl/⌘ + Enter)"><PenLine size={15} /><span>Edit</span></button>
              <button className={mode === "preview" ? "active" : ""} onClick={() => setMode("preview")} aria-pressed={mode === "preview"} aria-label="Preview frame" title="Preview frame (Ctrl/⌘ + Enter)"><Eye size={16} /><span>Preview</span></button>
            </div>
          </div>

          <div className="stage-content" ref={contentRef}>
            {mode === "edit" ? <div className="editor-wrap">
              <textarea ref={editorRef} className="markdown-editor" aria-label="Frame Markdown" placeholder={"# Your next big idea\n\nStart with a thought. Make it yours."} value={active?.content ?? ""} onChange={(event) => { const content = event.target.value; if (active) mutate((current) => updateSlide(current, active.id, { content })); }} spellCheck={false} style={{ fontSize: `${active?.fontSize ?? 28}px` }} />
            </div> : hasContent || activeIndex > 0 || isPresenting ? <div className={`preview-scroll${deck?.centerPreview ? " is-centered" : ""}`} key={active?.id} tabIndex={0} aria-label="Frame preview"><div className="preview-content" style={{ "--slide-font-size": `${active?.fontSize ?? 28}px` } as CSSProperties}><Markdown content={active?.content ?? ""} /></div></div> : <div className="empty-canvas">
              <div className="empty-symbol"><FrameMark /></div>
              <p className="empty-eyebrow">A BLANK FRAME. A FRESH START.</p>
              <h1>Give your ideas<br /><span>a little space.</span></h1>
              <p className="empty-description">A thought, a story, a few lines of code.<br />Whatever’s on your mind, start here.</p>
              <button className="start-writing" onClick={() => setMode("edit")} disabled={!deck}><PenLine size={15} />Start writing</button>
            </div>}
          </div>

          <div className="stage-bottom-bar flex items-center justify-between">
            {mode === "edit" ? <button className="format-markdown" aria-label="Format Markdown" title="Format Markdown" disabled={!hasContent || formatting.isFormatting} aria-busy={formatting.isFormatting} onClick={() => { setDeleted(null); void formatting.format(); }}>
                {formatting.isFormatting ? <LoaderCircle size={15} className="file-loading" /> : <WandSparkles size={15} />}<span>Format</span>
              </button> : <span className="stage-caption">{hasContent || activeIndex > 0 ? "Preview" : "Your frame is ready when you are."}</span>}
            <div className="stage-view-controls">
              <span className="stage-counter whitespace-nowrap" aria-label={`Frame ${activeIndex + 1} of ${count}`}>{number(activeIndex + 1)}<span> / </span>{number(count)}</span>
              <div className="font-controls" role="group" aria-label="Text size">
                <button aria-label="Decrease text size" title="Decrease text size" disabled={!active || active.fontSize <= MIN_FONT_SIZE} onClick={() => active && mutate((current) => updateSlide(current, active.id, { fontSize: active.fontSize - 2 }))}><Minus size={15} /></button>
                <output aria-label="Font size">{active?.fontSize ?? 28}<span>px</span></output>
                <button aria-label="Increase text size" title="Increase text size" disabled={!active || active.fontSize >= MAX_FONT_SIZE} onClick={() => active && mutate((current) => updateSlide(current, active.id, { fontSize: active.fontSize + 2 }))}><Plus size={15} /></button>
              </div>
            </div>
          </div>
        </section>

        <section className="filmstrip-region" aria-label="Your frames">
          {!verticalFrames && <div className="filmstrip-heading flex items-center justify-between"><h2>YOUR FRAMES <span>{number(count)}</span></h2><span className="filmstrip-hint">Select to switch · Drag to reorder</span></div>}
          <p className="sr-only" id="frame-reorder-help">Drag a frame or its handle to reorder. You can also focus a frame and press Alt + {verticalFrames ? "Up or Down" : "Left or Right"}. Press Escape to cancel a drag.</p>
          <div className="sr-only" role="status" aria-live="polite">{reorderMessage}</div>
          <div className={`filmstrip${reorder.drag ? " is-reordering" : ""}`} ref={stripRef} onPointerMove={reorder.onPointerMove} onPointerUp={reorder.onPointerUp} onPointerCancel={reorder.onPointerCancel} onLostPointerCapture={reorder.onLostPointerCapture} onClickCapture={reorder.onClickCapture}>
            {(deck?.slides ?? []).map((slide, index) => <div className={`slide-card ${slide.id === active?.id ? "is-active" : ""}${reorder.drag?.id === slide.id ? " is-dragging" : ""}${reorder.drag?.beforeId === slide.id ? " drop-before" : ""}${reorder.drag?.afterId === slide.id ? " drop-after" : ""}`} key={slide.id} data-slide-id={slide.id} style={reorder.drag?.id === slide.id ? { "--drag-offset": `${reorder.drag.offset}px` } as CSSProperties : undefined}>
              <div className="thumbnail-content" aria-hidden="true" inert>{slide.content.trim() ? <Markdown content={slide.content} thumbnail /> : <span className="thumbnail-empty"><Plus size={18} strokeWidth={1} /><span>Empty frame</span></span>}</div>
              <div className="card-footer" aria-hidden="true"><span>{number(index + 1)}</span><span className="active-indicator">{slide.id === active?.id ? "CURRENT" : ""}</span></div>
              <button className="slide-select" onClick={() => selectFrame(slide.id)} onPointerDown={(event) => reorder.onPointerDown(event, slide.id)} onKeyDown={(event) => reorderWithKeyboard(event, slide.id)} aria-describedby="frame-reorder-help" aria-label={`Select frame ${index + 1}${slide.content.trim() ? `: ${slide.content.replace(/[#*_`>]/g, "").split("\n")[0].slice(0, 60)}` : ": Empty frame"}`} aria-current={slide.id === active?.id ? "true" : undefined} />
              <button className="drag-frame" aria-label={`Move frame ${index + 1}`} aria-describedby="frame-reorder-help" title={`Drag to reorder · Alt + ${verticalFrames ? "↑ / ↓" : "← / →"}`} disabled={count < 2} onPointerDown={(event) => reorder.onPointerDown(event, slide.id, true)} onKeyDown={(event) => reorderWithKeyboard(event, slide.id)}><GripVertical size={15} /></button>
              <button className="delete-frame" aria-label={`Delete frame ${index + 1}`} title={`Delete frame ${index + 1}`} onClick={() => deleteFrame(slide.id, index)}><X size={12} /></button>
            </div>)}
            {!deck && Array.from({ length: 6 }, (_, index) => <div className="slide-card skeleton-card" key={index} />)}
            <button className="add-frame" onClick={addFrame} disabled={!deck} aria-label="Add frame"><span className="add-symbol"><Plus size={21} strokeWidth={1.5} /></span><span>New frame</span></button>
          </div>
        </section>
      </main>

      <footer className="app-footer flex items-center justify-between"><span>Markdown workspace<span className="footer-dot">.</span></span><span className="keyboard-hint"><kbd>ctrl / ⌘</kbd><kbd>↵</kbd><span>to {mode === "edit" ? "preview" : "edit"}</span><i /><kbd>{verticalFrames ? "↑" : "←"}</kbd><kbd>{verticalFrames ? "↓" : "→"}</kbd><span>to navigate</span></span></footer>
      {deleted ? <WorkspaceToast className="undo-toast"><span>{deleted.label}</span><button onClick={undoDelete}>Undo</button><button aria-label="Dismiss notification" onClick={() => setDeleted(null)}><X size={14} /></button></WorkspaceToast>
        : !formatting.isFormatting && formatting.feedback.message && <WorkspaceToast className={`undo-toast${formatting.feedback.error ? " is-error" : ""}`}><span>{formatting.feedback.message}</span>{formatting.canUndo && <button aria-label="Undo formatting" onClick={formatting.undo}>Undo</button>}<button aria-label="Dismiss notification" onClick={formatting.dismissFeedback}><X size={14} /></button></WorkspaceToast>}
    </div>
    {loadingPhase !== "ready" && <div className="workspace-loader" role="status"><span className="sr-only">Loading workspace</span><div className="loader-mark"><FrameMark loading /></div></div>}
    </div>
    {presentation.error && <WorkspaceToast className="file-feedback is-error" role="alert"><span>{presentation.error}</span><button aria-label="Dismiss fullscreen notification" onClick={presentation.dismissError}><X size={14} /></button></WorkspaceToast>}
    </WorkspaceToasts>
  );
}
