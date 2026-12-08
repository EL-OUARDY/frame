import * as prettier from "prettier/standalone";
import * as markdown from "prettier/plugins/markdown";
import { builders, utils } from "prettier/doc";

type MarkdownNode = {
  type: string;
  value?: string;
  children?: MarkdownNode[];
};

function codeContents(node: MarkdownNode): string[] {
  if (node.type === "code" || node.type === "inlineCode") {
    return [JSON.stringify([node.type, node.value])];
  }
  return (node.children ?? []).flatMap(codeContents);
}

export async function formatMarkdown(
  content: string,
  cursorOffset = 0,
): Promise<{ formatted: string; cursorOffset: number }> {
  const parser = markdown.parsers.markdown;
  const printer = markdown.printers.mdast;
  const parsed: {
    codes?: string[];
    options?: Parameters<typeof parser.parse>[1];
  } = {};
  const guardedMarkdown = {
    ...markdown,
    printers: {
      ...markdown.printers,
      mdast: {
        ...printer,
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
          parsed.codes = codeContents(ast);
          parsed.options = options;
          return ast;
        },
      },
    },
  };
  const result = await prettier.formatWithCursor(content, {
    parser: "markdown",
    plugins: [guardedMarkdown],
    proseWrap: "preserve",
    embeddedLanguageFormatting: "off",
    endOfLine: "lf",
    cursorOffset,
  });
  if (parsed.codes && parsed.options) {
    const formattedAst = await parser.parse(result.formatted, {
      ...parsed.options,
      originalText: result.formatted,
    });
    const formattedCodes = codeContents(formattedAst);
    if (parsed.codes.length !== formattedCodes.length || parsed.codes.some((code, index) => code !== formattedCodes[index])) {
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
