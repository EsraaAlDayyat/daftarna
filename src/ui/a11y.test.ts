/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Item 5 (contrast and focus): guard the light-theme colours and the focus ring
// on wrapped inputs against regressions.
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

const lightRoot = css.match(/^:root\s*\{([^}]*)\}/m)?.[1] ?? "";
function token(name: string): string {
  const m = lightRoot.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`--${name} not found in light :root`);
  return m[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("light theme contrast (WCAG 1.4.3, 4.5:1)", () => {
  const pairs: [string, string][] = [
    ["ink-soft", "paper"], ["ink-soft", "sheet"],
    ["paid", "paper"], ["paid", "sheet"], ["paid", "paid-bg"],
    ["owe", "paper"], ["owe", "sheet"], ["owe", "owe-bg"],
  ];
  it.each(pairs)("--%s on --%s", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("visible focus on wrapped inputs (WCAG 2.4.7)", () => {
  // Every wrapper that hides its input's outline must draw a ring with :focus-within
  const hidden = [...css.matchAll(/^\.([\w-]+) input:focus\s*\{\s*outline:\s*none;?\s*\}/gm)].map((m) => m[1]);

  it("covers the search bar and the name field", () => {
    expect(hidden).toEqual(expect.arrayContaining(["searchbar", "field-ic"]));
  });

  it.each(hidden)(".%s has a :focus-within ring", (cls) => {
    expect(css).toMatch(new RegExp(`\\.${cls}:focus-within\\s*\\{[^}]*box-shadow:\\s*0 0 0 2px var\\(--accent\\)`));
  });
});
