import { bits } from '../words.ts';
export function Rich({ text }: { text: string }) {
  return <>{bits(text).map((b, i) => (b.kind === 'bold' ? <b key={i}>{b.text}</b> : b.kind === 'code' ? <code key={i}>{b.text}</code> : b.text))}</>;
}
