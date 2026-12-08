import { parseDeck, type Deck } from "./deck.ts";

export function serializeWorkspace(deck: Deck): string {
  return `${JSON.stringify(deck, null, 2)}\n`;
}

export function parseWorkspaceFile(text: string): Deck {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("This file is not valid JSON.");
  }

  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "version" in value &&
    value.version !== 1
  ) {
    throw new Error("This workspace version is not supported.");
  }

  const deck = parseDeck(value);
  if (!deck) {
    throw new Error("This file does not contain a valid Frame workspace.");
  }
  return deck;
}
