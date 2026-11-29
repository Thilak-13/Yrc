import { Fragment, type ReactNode } from "react";

/**
 * Markdown-lite for idea abstracts: paragraphs, line breaks, **bold**, *italic* and "- " bullet
 * lists. Output is React elements built from plain strings, so React escapes everything else —
 * HTML, scripts and links render as literal text. Never uses dangerouslySetInnerHTML.
 */

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  // **bold** first, then *italic*. Like Markdown, the content must not start or end with a space,
  // so "2 * 3 * 4" stays literal; unmatched markers also stay literal.
  const pattern = /\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*|\*([^\s*](?:[^*\n]*?[^\s*])?)\*/g;
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${keyPrefix}-b${i++}`}>{m[1]}</strong>);
    else out.push(<em key={`${keyPrefix}-i${i++}`}>{m[2]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderLines(lines: string[], keyPrefix: string): ReactNode[] {
  return lines.map((line, i) => (
    <Fragment key={`${keyPrefix}-l${i}`}>
      {i > 0 && <br />}
      {renderInline(line, `${keyPrefix}-l${i}`)}
    </Fragment>
  ));
}

const BULLET = /^\s*-\s+/;

export function renderAbstract(source: string): ReactNode[] {
  const text = (source ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return [];
  const out: ReactNode[] = [];

  text.split(/\n\s*\n+/).forEach((block, b) => {
    // Within a block, consecutive bullet lines form a list; other lines form a paragraph.
    let run: string[] = [];
    let runIsList = false;
    let r = 0;
    const flush = () => {
      if (!run.length) return;
      const key = `b${b}-r${r++}`;
      if (runIsList) {
        out.push(
          <ul key={key} className="my-3 list-disc space-y-1 pl-6">
            {run.map((l, i) => (
              <li key={`${key}-${i}`}>{renderInline(l.replace(BULLET, ""), `${key}-${i}`)}</li>
            ))}
          </ul>,
        );
      } else {
        out.push(
          <p key={key} className="my-3 leading-relaxed">
            {renderLines(run, key)}
          </p>,
        );
      }
      run = [];
    };
    for (const line of block.split("\n")) {
      const isList = BULLET.test(line);
      if (run.length && isList !== runIsList) flush();
      runIsList = isList;
      run.push(line);
    }
    flush();
  });
  return out;
}

export function AbstractView({ text, className }: { text: string; className?: string }) {
  return <div className={className}>{renderAbstract(text)}</div>;
}
