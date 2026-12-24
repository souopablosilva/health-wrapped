import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const LENGTH_PROP = /\b(margin(?:Top|Bottom|Left|Right)?|padding(?:Top|Bottom|Left|Right)?|gap|rowGap|columnGap|fontSize|top|left|right|bottom|width|height|minWidth|maxWidth|minHeight|maxHeight|borderRadius):\s*-?\d+(?:\.\d+)?\b(?![\'"%a-zA-Z])/;

describe('Preact inline style units', () => {
  it('never passes unitless numbers for CSS length properties inside style={{ ... }}', () => {
    const dir = join(process.cwd(), 'src/components');
    const offenders: string[] = [];
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.tsx')) continue;
      const src = readFileSync(join(dir, file), 'utf8');
      const re = /style=\{\{/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        let depth = 0;
        let i = m.index + m[0].length - 2;
        while (i < src.length) {
          if (src[i] === '{') depth++;
          else if (src[i] === '}') {
            depth--;
            if (depth === 0) break;
          }
          i++;
        }
        const block = src.slice(m.index, i + 1);
        const bad = block.match(LENGTH_PROP);
        if (bad) offenders.push(`${file}: ${bad[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('mobile keyboard & iOS Safari input rules', () => {
  it('keeps form inputs at >= 16px to prevent iOS Safari auto-zoom and allows text selection in poster input', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/global.css'), 'utf8');
    expect(css).toMatch(/\.select,\s*\.input\s*\{[^}]*font-size:\s*16px/);
    expect(css).toMatch(/\.poster-controls\s+\.input\s*\{[^}]*font-size:\s*16px/);
    expect(css).toMatch(/\.poster-controls\s+\.input\s*\{[^}]*user-select:\s*text/);
  });
});
