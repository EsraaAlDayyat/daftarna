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

const src = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("focus ring is solid (WCAG 1.4.11)", () => {
  it("uses the full accent colour, not a faded mix", () => {
    const rule = css.match(/button:focus-visible[^{]*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toMatch(/outline:\s*3px solid var\(--accent\)/);
    expect(rule).not.toMatch(/color-mix|transparent/);
  });
});

describe("page structure (WCAG 1.3.1)", () => {
  it("home content sits in <main>", () => {
    expect(src("./Home.tsx")).toMatch(/<main className="wrap"/);
  });
  it("account sections have <h2> headings", () => {
    const tabs = src("./Tabs.tsx");
    expect(tabs.match(/<h2 className="acc-h">/g)?.length).toBe(2);
    expect(tabs).toMatch(/<h2><span aria-hidden="true">📌<\/span> \{t\.openTitle\}<\/h2>/);
  });
});

describe("focus returns to the opener when a sheet closes (WCAG 2.4.3)", () => {
  it("Sheet saves document.activeElement and focuses it on close", () => {
    const sheet = src("./Sheet.tsx");
    expect(sheet).toMatch(/const opener = document\.activeElement/);
    expect(sheet).toMatch(/opener\?\.isConnected\) opener\.focus\(/);
  });
});

describe("touch targets are at least 44px (WCAG 2.5.8 / brand rule)", () => {
  const minHeight = (sel: string) => {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = css.match(new RegExp(`^${esc}\\s*\\{([^}]*)\\}`, "m"))?.[1] ?? "";
    return Number(m.match(/min-height:\s*(\d+)px/)?.[1] ?? 0);
  };
  it.each([".btn.small", ".frow .cmeta button.phone-line"])("%s", (sel) => {
    expect(minHeight(sel)).toBeGreaterThanOrEqual(44);
  });
});

describe("emoji in the UI", () => {
  it("the lock is an SVG with hidden text, not 🔒", () => {
    const tabs = src("./Tabs.tsx");
    expect(tabs).not.toContain("🔒");
    expect(tabs).toMatch(/<Lock \/>.*<span className="sr-only">، \{t\.cantEditTheirs\}<\/span>/);
  });
  it("decorative emoji next to button text are aria-hidden", () => {
    const files = ["FriendSheet", "GroupSheets", "OperationSheet", "OrderSheet", "OutingSheet", "SplitFlow", "Tabs"];
    for (const f of files) {
      // An emoji right after a tag (">💬 ") or at the start of a JSX line means it is read aloud
      expect(src(`./${f}.tsx`), f).not.toMatch(/(>|^\s+)(💬|📄|🔗|🗑|🧾|🧮|📞|⏰|📌) \{/m);
    }
  });
});
