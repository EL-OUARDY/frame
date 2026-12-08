import * as prettier from "prettier/standalone";
import * as markdown from "prettier/plugins/markdown";
import * as babel from "prettier/plugins/babel";
import * as estree from "prettier/plugins/estree";
import * as typescript from "prettier/plugins/typescript";
import * as postcss from "prettier/plugins/postcss";
import * as html from "prettier/plugins/html";
import * as graphql from "prettier/plugins/graphql";
import * as yaml from "prettier/plugins/yaml";
import { builders, utils } from "prettier/doc";

const codePlugins = [babel, estree, typescript, postcss, html, graphql, yaml];

type MarkdownNode = {
  type: string;
  value?: string;
  lang?: string;
  position?: { start: { offset: number } };
  children?: MarkdownNode[];
};

function codeNodes(node: MarkdownNode): MarkdownNode[] {
  if (node.type === "code" || node.type === "inlineCode") {
    return [node];
  }
  return (node.children ?? []).flatMap(codeNodes);
}

export async function formatMarkdown(
  content: string,
  cursorOffset = 0,
): Promise<{ formatted: string; cursorOffset: number }> {
  const parser = markdown.parsers.markdown;
  const printer = markdown.printers.mdast;
  // The Markdown printer clones nodes while preprocessing, so match successful
  // embeddings to the parsed code by source position instead of object identity.
  const formattedCode = new Set<number>();
  const parsed: {
    codes?: MarkdownNode[];
    options?: Parameters<typeof parser.parse>[1];
  } = {};
  const guardedMarkdown = {
    ...markdown,
    printers: {
      ...markdown.printers,
      mdast: {
        ...printer,
        embed(...args: Parameters<NonNullable<typeof printer.embed>>) {
          const [path, options] = args;
          const node = path.node;
          if (node.type !== "code") return null;
          // Limit embedding to the supplied code languages. Markdown examples
          // keep their contents, including any nested unsupported code fences.
          const embedded = printer.embed?.(path, { ...options, plugins: codePlugins }) ?? null;
          if (typeof embedded !== "function") return embedded;
          return async (...embedArgs: Parameters<typeof embedded>) => {
            try {
              const doc = await embedded(...embedArgs);
              if (doc !== undefined && doc !== null && node.position?.start.offset !== undefined) {
                formattedCode.add(node.position.start.offset);
              }
              return doc;
            } catch {
              // Incomplete snippets remain verbatim without preventing the rest
              // of the document from being formatted.
              return undefined;
            }
          };
        },
        print(...args: Parameters<typeof printer.print>) {
          const node = args[0].node;
          if (node.type !== "code") return printer.print(...args);
          // Fences protect the final code line from the surrounding Markdown's
          // newline printer, which otherwise trims its trailing whitespace.
          const wasIndented = node.isIndented;
          node.isIndented = false;
          let doc;
          try {
            doc = printer.print(...args);
          } finally {
            node.isIndented = wasIndented;
          }
          return builders.markAsRoot(utils.mapDoc(doc, (part) => {
            if (typeof part === "string" || Array.isArray(part)) return part;
            if (part.type === "line" && part.hard) return builders.literallineWithoutBreakParent;
            return part;
          }));
        },
      },
    },
    parsers: {
      ...markdown.parsers,
      markdown: {
        ...parser,
        async parse(text: string, options: Parameters<typeof parser.parse>[1]) {
          const ast = await parser.parse(text, options);
          parsed.codes = codeNodes(ast);
          parsed.options = options;
          return ast;
        },
      },
    },
  };
  const result = await prettier.formatWithCursor(content, {
    parser: "markdown",
    plugins: [guardedMarkdown, ...codePlugins],
    proseWrap: "preserve",
    embeddedLanguageFormatting: "auto",
    endOfLine: "lf",
    cursorOffset,
  });
  if (parsed.codes && parsed.options) {
    const formattedAst = await parser.parse(result.formatted, {
      ...parsed.options,
      originalText: result.formatted,
    });
    const formattedCodes = codeNodes(formattedAst);
    if (parsed.codes.length !== formattedCodes.length || parsed.codes.some((code, index) => {
      const formatted = formattedCodes[index];
      return code.type !== formatted.type || code.lang !== formatted.lang ||
        (!formattedCode.has(code.position?.start.offset ?? -1) && code.value !== formatted.value);
    })) {
      const error = new Error("Formatting would change code contents. Your Markdown was left unchanged.");
      error.name = "MarkdownFormattingError";
      throw error;
    }
  }
  return {
    formatted: result.formatted,
    cursorOffset: Math.max(0, Math.min(result.formatted.length, result.cursorOffset)),
  };
}
