import assert from "node:assert/strict";
import test from "node:test";
import { highlightMarkdown } from "./highlight-markdown.ts";

function hasToken(source: string, text: string, className: string): boolean {
  return highlightMarkdown(source).some((segment) =>
    segment.text === text && segment.className?.split(" ").includes(className),
  );
}

test("fenced language aliases select language-specific tokens", () => {
  const examples = [
    ["ts", "const answer: number = 42;", "number", "hljs-built_in"],
    ["javascript", "const answer = 42;", "const", "hljs-keyword"],
    ["json", '{"answer": 42}', '"answer"', "hljs-attr"],
    ["css", ".note { color: red; }", ".note", "hljs-selector-class"],
    ["html", '<div title="hello">Hi</div>', "div", "hljs-name"],
  ];

  for (const [language, code, token, className] of examples) {
    const source = `\`\`\`${language}\n${code}\n\`\`\`\n`;
    assert.ok(hasToken(source, token, className), language);
  }
});

test("highlighting preserves every source character and line ending", () => {
  const examples = [
    "",
    " \t\r\n",
    "# Notes\r\n\r\n```ts title=sample\r\n\tconst café = '🌍';  \r\n\r\n```\r\n",
    "> - ~~~js\r\n>   \tconst x = 42;\r\n>   ~~~\r\n\t\n",
    "```html\n<script>alert('literal')</script>\n&amp; < >\n```\n",
    "```js\rconst value = '\u0000';\r```\r",
  ];

  for (const source of examples) {
    assert.equal(highlightMarkdown(source).map((segment) => segment.text).join(""), source);
  }
});

test("unlabelled and unknown fenced languages remain plain text", () => {
  for (const language of ["", "not-a-language", "text"]) {
    const source = `before\n\n\`\`\`${language}\nconst value = 42;\n\`\`\`\n`;
    const segments = highlightMarkdown(source);
    assert.equal(segments.map((segment) => segment.text).join(""), source);
    assert.ok(segments.every((segment) => !segment.className));
  }
});

test("unfinished fences highlight while their code is being typed", () => {
  const source = "```ts\nconst value: number = 42;\nconst partial = 'open";
  assert.ok(hasToken(source, "const", "hljs-keyword"));
  assert.ok(hasToken(source, "number", "hljs-built_in"));
  assert.equal(highlightMarkdown(source).map((segment) => segment.text).join(""), source);
});

test("nested fences highlight code without coloring container markers", () => {
  const source = "> - ~~~js\r\n>   /* first line\r\n>\r\n>   last line */\r\n>   const value = 42;\r\n>   ~~~\r\n";
  const segments = highlightMarkdown(source);
  assert.ok(segments.some((segment) => segment.text.includes("last line */") && segment.className === "hljs-comment"));
  assert.ok(hasToken(source, "const", "hljs-keyword"));
  assert.ok(segments.filter((segment) => segment.className).every((segment) => !segment.text.includes(">")));
  assert.equal(segments.map((segment) => segment.text).join(""), source);
});

test("fence boundaries respect marker kind and length across multiple blocks", () => {
  const source = [
    "````js", "/*", "```", "~~~", "*/", "const first = 1;", "````",
    "outside const text", "", "~~~json", '{"second": true}', "~~~~", "",
  ].join("\n");
  const segments = highlightMarkdown(source);
  assert.ok(segments.some((segment) => segment.text.includes("```\n~~~") && segment.className === "hljs-comment"));
  assert.ok(hasToken(source, "const", "hljs-keyword"));
  assert.ok(hasToken(source, '"second"', "hljs-attr"));
  assert.ok(segments.some((segment) => segment.text.includes("outside const text") && !segment.className));
  assert.equal(segments.map((segment) => segment.text).join(""), source);
});

test("inline and indented fence-like source stays plain", () => {
  const source = "Inline `const value = 1`\n\n    ```js\n    const value = 1\n    ```\n";
  assert.ok(highlightMarkdown(source).every((segment) => !segment.className));
});
