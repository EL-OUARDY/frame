import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { formatMarkdown } from "./format-markdown.ts";

function renderMarkdown(content: string): string {
  return renderToStaticMarkup(createElement(ReactMarkdown, {
    children: content,
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypeRaw],
  }));
}

test("formatting cleans up table, list, and excess blank-line spacing", async () => {
  const content = "# Notes\n\n\n|a|b|\n|---|---|\n|1|2|\n\n*   one\n* two\n\n\nDone";
  const result = await formatMarkdown(content);

  assert.equal(result.formatted, "# Notes\n\n| a   | b   |\n| --- | --- |\n| 1   | 2   |\n\n- one\n- two\n\nDone\n");
  assert.equal(result.cursorOffset, 0);
});

test("formatting already formatted markdown is idempotent", async () => {
  const first = await formatMarkdown("##   Heading\n\n*   **bold**\n* [link](https://example.com)\n");
  const second = await formatMarkdown(first.formatted, first.cursorOffset);
  assert.deepEqual(second, first);
});

test("formatting preserves space-based and backslash hard breaks", async () => {
  const content = "First line  \nSecond line\\\nThird line\n";
  const result = await formatMarkdown(content);

  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
  assert.equal((renderMarkdown(result.formatted).match(/<br\/>/g) ?? []).length, 2);
});

test("formatting does not trim away an initial indented code block", async () => {
  const content = "    const value = 1;\n      console.log(value);\n\nFollowing paragraph.\n";
  const result = await formatMarkdown(content);

  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
  assert.ok(renderMarkdown(result.formatted).startsWith("<pre><code>"));
});

test("formatting preserves fenced code indentation and whitespace without formatting its language", async () => {
  const code = "    const thing={one:1};\n      return  thing;\n";
  const content = "Before\n\n```javascript\n" + code + "```\n\nAfter\n";
  const result = await formatMarkdown(content);

  assert.ok(result.formatted.includes(code));
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
});

test("formatting cleans surrounding markdown while retaining significant fenced-code whitespace", async () => {
  const content = '##   Example\n\n\n```python\nmessage = """Keep these spaces  \nand this line."""\n  \n```\n';
  const result = await formatMarkdown(content);

  assert.ok(result.formatted.startsWith("## Example\n\n```python\n"));
  assert.ok(result.formatted.includes('message = """Keep these spaces  \nand this line."""\n  \n'));
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
  assert.deepEqual(await formatMarkdown(result.formatted, result.cursorOffset), result);
});

test("formatting preserves trailing whitespace in indented code", async () => {
  const content = "    first();  \n      second();\t\n\nFollowing paragraph.\n";
  const result = await formatMarkdown(content);

  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
  assert.ok(result.formatted.includes("first();  \n"));
  assert.ok(result.formatted.includes("second();\t\n"));
});

test("formatting preserves code whitespace when normalizing its surrounding list indentation", async () => {
  const content = "-   Example\n\n    ```typescript\n    const config = { ok: true };  \n      next();\t\n    ```\n";
  const result = await formatMarkdown(content);

  assert.notEqual(result.formatted, content);
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
  assert.ok(result.formatted.includes("const config = { ok: true };  \n"));
});

test("formatting preserves whitespace in a code fence nested in a quoted list", async () => {
  const content = "> 1. Example\n>\n>    ```ts\n>    const value = 1;  \n>      next();\t\n>    ```\n";
  const result = await formatMarkdown(content);

  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
  assert.ok(renderMarkdown(result.formatted).includes('<pre><code class="language-ts">'));
});

test("formatting normalizes CRLF while retaining code whitespace and its cursor", async () => {
  const content = "*   Intro\r\n\r\n```ts\r\nconst x = 1;  \r\n\treturn x;\t\r\n```\r\n";
  const result = await formatMarkdown(content, content.indexOf("return") + 3);

  assert.ok(!result.formatted.includes("\r"));
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content.replace(/\r\n/g, "\n")));
  assert.equal(result.cursorOffset, result.formatted.indexOf("return") + 3);
});

test("formatting a TypeScript fence preserves blank lines, tabs, cursor, and repeated output", async () => {
  const code = "\nconst values: number[] = [1, 2];  \n\n\tconst mapper = (value: number) => value * 2;\t\n\n";
  const content = "##   Typed example\n\n\n```ts\n" + code + "```\n";
  const result = await formatMarkdown(content, content.indexOf("mapper") + 3);

  assert.ok(result.formatted.startsWith("## Typed example\n\n"));
  assert.ok(result.formatted.includes("```ts\n" + code + "```"));
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
  assert.equal(result.cursorOffset, result.formatted.indexOf("mapper") + 3);
  assert.deepEqual(await formatMarkdown(result.formatted, result.cursorOffset), result);
});

test("formatting preserves inline code with significant spaces and backticks", async () => {
  const content = "Use `a  b` and `` `inside` `` in the sentence.\n";
  const result = await formatMarkdown(content);
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
});

test("formatting preserves the contents of a fenced block nested inside a list", async () => {
  const content = "- Example\n\n  ```python\n  if True:\n      print( 'hello' )\n  ```\n";
  const result = await formatMarkdown(content);
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
});

test("formatting preserves manual paragraph wrapping and long lines", async () => {
  const content = "This deliberately long paragraph line keeps the author's chosen line breaks even when it exceeds the usual print width of eighty characters.\nThis second line stays separate.\nA short third line.\n";
  const result = await formatMarkdown(content);
  assert.equal(result.formatted, content);
});

test("formatting preserves explicit table alignments, links, and task states", async () => {
  const content = "|Left|Center|Right|\n|:---|:---:|---:|\n|[site](https://example.com/a?b=1 \"Title\")|`code`|42|\n\n- [x] Completed\n- [ ] Pending **work**\n";
  const result = await formatMarkdown(content);
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
});

test("formatting supports raw HTML and preserves its rendered contents", async () => {
  const content = '<details>\n<summary>Details</summary>\n\n**Markdown** remains inside.\n\n<div class="notice">Keep <em>this</em> &amp; that.</div>\n</details>\n\nA <span title="two words">small</span> sentence.<br>Next line.\n';
  const result = await formatMarkdown(content);
  assert.equal(renderMarkdown(result.formatted), renderMarkdown(content));
});

test("formatting relocates the cursor within the same Unicode text", async () => {
  const content = "*   🌍 Hello\n*    café target\n";
  const result = await formatMarkdown(content, content.indexOf("target") + 3);

  assert.notEqual(result.formatted, content);
  assert.equal(result.cursorOffset, result.formatted.indexOf("target") + 3);
});

test("formatting uses LF line endings and returns bounded cursors at document edges", async () => {
  const content = "# Heading\r\n\r\n*    item\r\n";
  for (const cursorOffset of [0, content.length]) {
    const result = await formatMarkdown(content, cursorOffset);
    assert.ok(!result.formatted.includes("\r"));
    assert.ok(Number.isInteger(result.cursorOffset));
    assert.ok(result.cursorOffset >= 0 && result.cursorOffset <= result.formatted.length);
  }
  for (const empty of ["", "   ", "\n\n", "  \n"]) {
    assert.deepEqual(await formatMarkdown(empty), { formatted: "", cursorOffset: 0 });
  }
});
