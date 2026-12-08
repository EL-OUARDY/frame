"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Slide } from "@/lib/deck";

type UndoFormat = { id: string; before: string; after: string; cursor: number };

export function useMarkdownFormatting(
  active: Slide | undefined,
  mode: "edit" | "preview",
  editorRef: RefObject<HTMLTextAreaElement | null>,
  apply: (id: string, expectedContent: string, content: string) => void,
) {
  const [isFormatting, setIsFormatting] = useState(false);
  const [feedback, setFeedback] = useState({ message: "", error: false });
  const [previous, setPrevious] = useState<UndoFormat | null>(null);
  const [restore, setRestore] = useState<{ id: string; content: string; cursor: number; scrollTop: number; focusTarget: Element | null } | null>(null);
  const requestRef = useRef(0);
  const latestRef = useRef({ active, mode });

  const dismissFeedback = useCallback(() => {
    requestRef.current += 1;
    setIsFormatting(false);
    setFeedback({ message: "", error: false });
    setPrevious(null);
  }, []);

  useEffect(() => {
    if (!feedback.message || isFormatting) return;
    const timer = window.setTimeout(dismissFeedback, 6000);
    return () => window.clearTimeout(timer);
  }, [feedback, isFormatting, dismissFeedback]);

  useLayoutEffect(() => { latestRef.current = { active, mode }; }, [active, mode]);
  useLayoutEffect(() => {
    requestRef.current += 1;
    if (isFormatting) setFeedback({ message: "", error: false });
    setIsFormatting(false);
    setRestore(null);
    return () => { requestRef.current += 1; };
  }, [active?.id, mode]);
  useLayoutEffect(() => { dismissFeedback(); }, [active?.id, dismissFeedback]);

  useLayoutEffect(() => {
    if (!restore) return;
    const editor = editorRef.current;
    const focused = document.activeElement;
    const mayRestoreFocus = focused === restore.focusTarget || focused === editor || focused === document.body;
    if (editor && mayRestoreFocus && mode === "edit" && active?.id === restore.id && editor.value === restore.content) {
      editor.focus({ preventScroll: true });
      editor.setSelectionRange(restore.cursor, restore.cursor);
      editor.scrollTop = restore.scrollTop;
    }
    setRestore(null);
  }, [restore, active?.id, mode, editorRef]);

  const format = async () => {
    if (!active?.content.trim() || mode !== "edit" || isFormatting) return;
    const source = active;
    const cursor = editorRef.current?.selectionStart ?? 0;
    const scrollTop = editorRef.current?.scrollTop ?? 0;
    const focusTarget = document.activeElement;
    const request = ++requestRef.current;
    setIsFormatting(true);
    setFeedback({ message: "Formatting…", error: false });
    try {
      const { formatMarkdown } = await import("@/lib/format-markdown");
      const result = await formatMarkdown(source.content, cursor);
      if (request !== requestRef.current) return;
      const latest = latestRef.current;
      if (latest.mode !== "edit" || latest.active?.id !== source.id) return;
      if (latest.active.content !== source.content) {
        setFeedback({ message: "Text changed. Format again to use the latest version.", error: false });
        return;
      }
      if (result.formatted === source.content) {
        setFeedback({ message: "Markdown is already formatted", error: false });
      } else {
        apply(source.id, source.content, result.formatted);
        setPrevious({ id: source.id, before: source.content, after: result.formatted, cursor });
        setFeedback({ message: "Markdown formatted", error: false });
      }
      setRestore({ id: source.id, content: result.formatted, cursor: result.cursorOffset, scrollTop, focusTarget });
    } catch (error) {
      if (request === requestRef.current) setFeedback({
        message: error instanceof Error && error.name === "MarkdownFormattingError" ? error.message : "Couldn't format this Markdown. Your text is unchanged.",
        error: true,
      });
    } finally {
      if (request === requestRef.current) setIsFormatting(false);
    }
  };

  const canUndo = !!previous && previous.id === active?.id && previous.after === active.content;
  const undo = () => {
    if (!previous || !canUndo) return;
    const scrollTop = editorRef.current?.scrollTop ?? 0;
    apply(previous.id, previous.after, previous.before);
    setRestore({ id: previous.id, content: previous.before, cursor: previous.cursor, scrollTop, focusTarget: document.activeElement });
    setPrevious(null);
    setFeedback({ message: "Formatting undone", error: false });
  };

  return { format, isFormatting, feedback, canUndo, undo, dismissFeedback };
}
