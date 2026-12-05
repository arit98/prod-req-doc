/**
 * Text layout shared by the canvas proof renderer and the PDF exporter.
 *
 * Both call `wrapLines` with their own measurement function, so a line that
 * fits on screen fits on the printed page too.
 */

export interface TextLayoutOptions {
  text: string;
  maxWidthMm: number;
  fontSizeMm: number;
  lineHeight: number;
  measure: (text: string, fontSizeMm: number) => number; // → mm
  uppercase?: boolean;
  letterSpacingMm?: number;
}

export interface LaidOutLine {
  text: string;
  widthMm: number;
}

/** Word-wraps to the box width; hard-breaks words that are wider than the box. */
export function wrapLines(opts: TextLayoutOptions): LaidOutLine[] {
  const source = opts.uppercase ? opts.text.toUpperCase() : opts.text;
  const paragraphs = source.split('\n');
  const lines: LaidOutLine[] = [];

  for (const paragraph of paragraphs) {
    if (paragraph.trim() === '') {
      lines.push({ text: '', widthMm: 0 });
      continue;
    }
    const words = paragraph.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (opts.measure(candidate, opts.fontSizeMm) <= opts.maxWidthMm || current === '') {
        current = candidate;
        // A single word wider than the box: hard-split it so it can't overflow.
        while (opts.measure(current, opts.fontSizeMm) > opts.maxWidthMm && current.length > 1) {
          let cut = current.length - 1;
          while (cut > 1 && opts.measure(current.slice(0, cut), opts.fontSizeMm) > opts.maxWidthMm) cut--;
          lines.push({ text: current.slice(0, cut), widthMm: opts.measure(current.slice(0, cut), opts.fontSizeMm) });
          current = current.slice(cut);
        }
      } else {
        lines.push({ text: current, widthMm: opts.measure(current, opts.fontSizeMm) });
        current = word;
      }
    }
    if (current) lines.push({ text: current, widthMm: opts.measure(current, opts.fontSizeMm) });
  }

  return lines.length ? lines : [{ text: '', widthMm: 0 }];
}

/** CSS-style font shorthand in mm-scaled px for canvas rendering. */
export function canvasFont(el: {
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
  fontSize: number;
}, pxPerMm: number): string {
  const family =
    el.fontFamily === 'serif'
      ? '"Times New Roman", Times, serif'
      : el.fontFamily === 'mono'
        ? '"Courier New", Courier, monospace'
        : 'Arial, Helvetica, sans-serif';
  return `${el.fontStyle} ${el.fontWeight} ${el.fontSize * pxPerMm}px ${family}`;
}

/** Maps a design font family to a PDF standard font key. */
export function pdfFontKey(el: { fontFamily: string; fontWeight: string; fontStyle: string }): string {
  const family = el.fontFamily === 'serif' ? 'Times' : el.fontFamily === 'mono' ? 'Courier' : 'Helvetica';
  const bold = el.fontWeight === 'bold';
  const italic = el.fontStyle === 'italic';
  if (family === 'Times') {
    return bold ? (italic ? 'TimesBoldItalic' : 'TimesBold') : italic ? 'TimesItalic' : 'TimesRegular';
  }
  if (family === 'Courier') {
    return bold ? (italic ? 'CourierBoldOblique' : 'CourierBold') : italic ? 'CourierOblique' : 'CourierRegular';
  }
  return bold ? (italic ? 'HelveticaBoldOblique' : 'HelveticaBold') : italic ? 'HelveticaOblique' : 'HelveticaRegular';
}
