import { common, createLowlight } from "lowlight";
import { parse, postprocess, preprocess } from "micromark";

const lowlight = createLowlight(common);

export type HighlightSegment = {
  text: string;
  className?: string;
};

type SourceRange = { start: number; end: number };
type CodeBlock = { language: string; ranges: SourceRange[] };
type HighlightNode = ReturnType<typeof lowlight.highlight>["children"][number];

function append(segments: HighlightSegment[], text: string, className?: string) {
  if (!text) return;
  const previous = segments.at(-1);
  if (previous && previous.className === className) {
    previous.text += text;
  } else {
    segments.push(className ? { text, className } : { text });
  }
}

function flatten(nodes: HighlightNode[], segments: HighlightSegment[], inheritedClass?: string) {
  for (const node of nodes) {
    if (node.type === "text") {
      append(segments, node.value, inheritedClass);
    } else if (node.type === "element") {
      const classes = node.properties.className;
      const className = Array.isArray(classes) ? classes.join(" ") : undefined;
      flatten(node.children, segments, className || inheritedClass);
    }
  }
}

function codeBlocks(content: string): CodeBlock[] {
  const events = postprocess(parse().document().write(preprocess()(content, undefined, true)));
  const blocks: CodeBlock[] = [];
  let block: CodeBlock | undefined;

  for (const [event, token] of events) {
    if (token.type === "codeFenced") {
      if (event === "enter") {
        block = { language: "", ranges: [] };
        blocks.push(block);
      } else {
        block = undefined;
      }
    } else if (event === "enter" && block) {
      const start = token.start.offset;
      if (token.type === "codeFencedFenceInfo") {
        block.language = content.slice(start, token.end.offset).toLowerCase();
      } else if (token.type === "codeFlowValue") {
        block.ranges.push({ start, end: token.end.offset });
      } else if (token.type === "lineEnding" || token.type === "lineEndingBlank") {
        // A nested token's end may include the next line's quote/list prefix.
        // Only the literal newline belongs to the code passed to lowlight.
        const length = content.startsWith("\r\n", start) ? 2 : 1;
        block.ranges.push({ start, end: start + length });
      }
    }
  }
  return blocks;
}

/** Color source text without changing any characters or producing HTML. */
export function highlightMarkdown(content: string): HighlightSegment[] {
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  let blocks: CodeBlock[];
  try {
    blocks = codeBlocks(content);
  } catch {
    // Editing must remain possible even when a parser cannot process the input.
    return [{ text: content }];
  }

  for (const block of blocks) {
    if (!block.language || !lowlight.registered(block.language)) continue;
    const code = block.ranges.map(({ start, end }) => content.slice(start, end)).join("");
    const tokens: HighlightSegment[] = [];
    try {
      flatten(lowlight.highlight(block.language, code).children, tokens);
    } catch {
      continue;
    }
    // Token offsets are useful only if the highlighter preserved the source.
    if (tokens.map((token) => token.text).join("") !== code) continue;

    let tokenIndex = 0;
    let tokenOffset = 0;
    for (const range of block.ranges) {
      append(segments, content.slice(cursor, range.start));
      cursor = range.start;
      while (cursor < range.end) {
        const token = tokens[tokenIndex];
        const length = Math.min(range.end - cursor, token.text.length - tokenOffset);
        append(segments, content.slice(cursor, cursor + length), token.className);
        cursor += length;
        tokenOffset += length;
        if (tokenOffset === token.text.length) {
          tokenIndex++;
          tokenOffset = 0;
        }
      }
    }
  }
  append(segments, content.slice(cursor));
  return segments;
}
