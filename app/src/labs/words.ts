import type { Builder } from '../builder/core/compile.ts';
export function blockTitle(b: Pick<Builder, 'BLOCKS' | 'known'>, type: string): string { return b.known(type) ? b.BLOCKS[type].title : type; }

// **bold** and `code` of a lab text, as parts. Nothing else is read.
export type Bit = { kind: 'text' | 'bold' | 'code'; text: string };
export function bits(text: string): Bit[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((t): Bit =>
    t.startsWith('**') && t.length > 4 ? { kind: 'bold', text: t.slice(2, -2) } : t.startsWith('`') && t.length > 2 ? { kind: 'code', text: t.slice(1, -1) } : { kind: 'text', text: t });
}
