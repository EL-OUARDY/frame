"use client";

import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { highlightMarkdown } from "@/lib/highlight-markdown";

type MarkdownEditorProps = {
  value: string;
  fontSize: number;
  editorRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
};

export function MarkdownEditor({ value, fontSize, editorRef, onChange }: MarkdownEditorProps) {
  const highlightRef = useRef<HTMLPreElement>(null);
  const tokens = useMemo(() => highlightMarkdown(value), [value]);

  const syncHighlight = () => {
    const editor = editorRef.current;
    const highlight = highlightRef.current;
    if (!editor || !highlight) return;
    // Match the text area's usable width, including when its scrollbar appears.
    highlight.style.width = `${editor.clientWidth}px`;
    highlight.scrollTop = editor.scrollTop;
    highlight.scrollLeft = editor.scrollLeft;
  };

  useLayoutEffect(syncHighlight);
  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const observer = new ResizeObserver(syncHighlight);
    observer.observe(editor);
    return () => observer.disconnect();
  }, [editorRef]);

  return <div className="markdown-input" style={{ fontSize: `${fontSize}px` }}>
    <pre ref={highlightRef} className="markdown-editor-highlight" aria-hidden="true">
      {tokens.map((token, index) => token.className
        ? <span className={token.className} key={index}>{token.text}</span>
        : token.text)}
      {value.endsWith("\n") ? "\n" : null}
    </pre>
    <textarea
      ref={editorRef}
      className="markdown-editor"
      aria-label="Frame Markdown"
      placeholder={"# Your next big idea\n\nStart with a thought. Make it yours."}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onScroll={syncHighlight}
      spellCheck={false}
    />
  </div>;
}
