import type { ReactNode } from "react";

const MATH_SYMBOLS: Record<string, string> = {
  times: "×",
  cdot: "×",
  div: "÷",
  cdots: "…",
  ldots: "…",
  approx: "≈",
  neq: "≠",
  leq: "≤",
  geq: "≥",
  le: "≤",
  ge: "≥",
  pm: "±",
  infty: "∞",
  to: "→",
  rightarrow: "→",
  Rightarrow: "⇒",
  quad: " ",
  qquad: " ",
};

/** Make the inside of a LaTeX span readable as plain text: \text{}, \frac{}{}, \boxed{} and common symbols. */
function plainMath(tex: string): string {
  return tex
    .replace(/\\(?:text|mathrm|textbf|mathbf|operatorname)\{([^{}]*)\}/g, "$1")
    .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => {
      const wrap = (x: string) => (/^[\w.]+$/.test(x.trim()) ? x.trim() : `(${x.trim()})`);
      return `${wrap(a)}/${wrap(b)}`;
    })
    .replace(/\\boxed\{([^{}]*)\}/g, "$1")
    .replace(/\^\{([^{}]*)\}/g, "^$1")
    .replace(/\\(?:left|right)(?=[()[\]|.])/g, "")
    .replace(/\\([%$#&_{}])/g, "$1")
    .replace(/\\([a-zA-Z]+)/g, (whole, name: string) => MATH_SYMBOLS[name] ?? whole)
    .replace(/\\[,;! ]/g, " ")
    .trim();
}

/** Unwrap $$ … $$, \[ … \] and \( … \) so model math reads as plain text; fenced and inline code are left untouched. */
export function unwrapLatex(text: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => plainMath(tex))
            .replace(/\\\[([\s\S]*?)\\\]/g, (_, tex: string) => plainMath(tex))
            .replace(/\\\(([\s\S]*?)\\\)/g, (_, tex: string) => plainMath(tex)),
    )
    .join("");
}

/* ---- Inline: `code`, **bold**, *italic* ---- */

const INLINE =
  /(`+)([^\n]*?[^`\n])\1(?!`)|\*\*(?=\S)([\s\S]*?\S)\*\*|(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])/;

function withBreaks(text: string, key: string): ReactNode[] {
  return text.split("\n").flatMap((line, i) => (i === 0 ? [line] : [<br key={`${key}br${i}`} />, line]));
}

function renderInline(text: string, key = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(...withBreaks(rest, `${key}t${n}`));
      break;
    }
    if (m.index > 0) out.push(...withBreaks(rest.slice(0, m.index), `${key}t${n}`));
    const k = `${key}.${n++}`;
    if (m[1] !== undefined) {
      out.push(
        <code key={k} className="font-mono text-[0.88em] bg-muted px-1 py-[1px] text-ink">
          {m[2].trim() || m[2]}
        </code>,
      );
    } else if (m[3] !== undefined) {
      out.push(
        <strong key={k} className="font-semibold text-ink">
          {renderInline(m[3], k)}
        </strong>,
      );
    } else {
      out.push(<em key={k}>{renderInline(m[4], k)}</em>);
    }
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

/* ---- Blocks: fences, headings, rules, lists, paragraphs ---- */

type ListItem = { text: string; children: Block[] };
type Block =
  | { kind: "code"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "rule" }
  | { kind: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { kind: "para"; text: string };

const FENCE_OPEN = /^(\s*)```(?!.*```)/;
const FENCE_CLOSE = /^\s*```\s*$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;

const indentOf = (line: string) => line.length - line.trimStart().length;
const isOrdered = (marker: string) => /\d/.test(marker);

/** True when a line opens a block that cuts a running paragraph short. */
function interruptsParagraph(line: string): boolean {
  if (FENCE_OPEN.test(line) || HEADING.test(line) || RULE.test(line)) return true;
  const m = line.match(LIST_ITEM);
  return !!m && (!isOrdered(m[2]) || parseInt(m[2], 10) === 1);
}

function parseList(lines: string[], from: number): { block: Block; next: number } {
  const first = lines[from].match(LIST_ITEM)!;
  const baseIndent = first[1].length;
  const ordered = isOrdered(first[2]);
  const raw: string[][] = [];
  let i = from;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      const ahead = lines.slice(i + 1).find((l) => l.trim());
      const aheadItem = ahead?.match(LIST_ITEM);
      const continues =
        ahead !== undefined &&
        (indentOf(ahead) > baseIndent || (!!aheadItem && aheadItem[1].length === baseIndent && isOrdered(aheadItem[2]) === ordered));
      if (!continues) break;
      raw[raw.length - 1].push("");
      i++;
      continue;
    }
    const item = line.match(LIST_ITEM);
    if (item && item[1].length <= baseIndent) {
      if (isOrdered(item[2]) !== ordered) break;
      raw.push([item[3]]);
    } else if (indentOf(line) > baseIndent) {
      raw[raw.length - 1].push(line.slice(Math.min(indentOf(line), baseIndent + first[2].length + 1)));
    } else if (lines[i - 1]?.trim() && !interruptsParagraph(line)) {
      raw[raw.length - 1].push(line.trim());
    } else {
      break;
    }
    i++;
  }

  const items = raw.map((itemLines) => {
    const blocks = parseBlocks(itemLines);
    const lead = blocks[0]?.kind === "para" ? blocks.shift() : undefined;
    return { text: lead?.kind === "para" ? lead.text : "", children: blocks };
  });
  return { block: { kind: "list", ordered, start: ordered ? parseInt(first[2], 10) : 1, items }, next: i };
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = line.match(FENCE_OPEN);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !FENCE_CLOSE.test(lines[i])) {
        const l = lines[i++];
        body.push(l.slice(Math.min(indentOf(l), fence[1].length)));
      }
      i++;
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ kind: "heading", text: heading[1] });
      i++;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ kind: "rule" });
      i++;
      continue;
    }

    if (LIST_ITEM.test(line)) {
      const { block, next } = parseList(lines, i);
      blocks.push(block);
      i = next;
      continue;
    }

    const para = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !interruptsParagraph(lines[i])) para.push(lines[i++].trim());
    blocks.push({ kind: "para", text: para.join("\n") });
  }
  return blocks;
}

function renderBlocks(blocks: Block[], key: string): ReactNode[] {
  return blocks.map((b, n) => {
    const k = `${key}.${n}`;
    switch (b.kind) {
      case "code":
        return (
          <pre key={k} className="bg-paper border border-rule font-mono text-[12.5px] leading-relaxed p-3 overflow-x-auto text-ink">
            <code>{b.text}</code>
          </pre>
        );
      case "heading":
        return (
          <h4 key={k} className="text-[14px] font-semibold text-ink pt-1">
            {renderInline(b.text, k)}
          </h4>
        );
      case "rule":
        return <hr key={k} className="border-rule" />;
      case "list": {
        const items = b.items.map((item, j) => (
          <li key={`${k}.${j}`}>
            {renderInline(item.text, `${k}.${j}`)}
            {item.children.length > 0 && <div className="mt-1 space-y-2.5">{renderBlocks(item.children, `${k}.${j}`)}</div>}
          </li>
        ));
        return b.ordered ? (
          <ol key={k} start={b.start === 1 ? undefined : b.start} className="list-decimal pl-5 space-y-1">
            {items}
          </ol>
        ) : (
          <ul key={k} className="list-disc pl-5 space-y-1">
            {items}
          </ul>
        );
      }
      case "para":
        return <p key={k}>{renderInline(b.text, k)}</p>;
    }
  });
}

/** Model and scenario prose: light Markdown (fences, headings, lists, `code`, **bold**, *italic*) plus unwrapped LaTeX. */
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = parseBlocks(unwrapLatex(text).replace(/\r\n?/g, "\n").split("\n"));
  return <div className={`space-y-2.5 break-words ${className}`}>{renderBlocks(blocks, "b")}</div>;
}

/** Single-line variant: inline `code`, **bold** and *italic* only, no block structure. */
export function InlineText({ text, className }: { text: string; className?: string }) {
  return <span className={className}>{renderInline(unwrapLatex(text))}</span>;
}
