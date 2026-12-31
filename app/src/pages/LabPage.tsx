import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { url } from '../lib/url.ts';
import { LEVELS } from '../labs/list.ts';
import type { LabInfo } from '../labs/list.ts';

// The page of one lab. On disk it is a light frame with the text; the lab needs the browser, so it
// loads after the page is up.
export function labPage(id: string): ComponentType {
  const level = LEVELS.find((l) => l.labs.some((x) => x.id === id))!, info = level.labs.find((x) => x.id === id)!;
  return function LabPage() {
    const [Lab, setLab] = useState<ComponentType<{ info: LabInfo }> | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      let on = true;
      import('../labs/ui/LabApp.tsx').then((m) => { if (on) setLab(() => m.LabApp); }, () => { if (on) setFailed(true); });
      return () => { on = false; };
    }, []);
    if (Lab) return <Lab info={info} />;
    // Utility classes only: their styles are on every page.
    return (
      <div className="fixed inset-0 z-20 flex flex-col bg-page text-text">
        <header className="flex h-12 flex-none items-center gap-3 border-b border-border bg-panel px-3.5 text-sm">
          <a className="flex items-center text-text no-underline" href={url('')} aria-label="shipblocks home">
            <img className="size-6 light:hidden" src={url('assets/logo-dark.svg')} alt="" width="24" height="24" />
            <img className="hidden size-6 light:block" src={url('assets/logo-light.svg')} alt="" width="24" height="24" />
          </a>
          <a className="text-muted no-underline" href={url('labs.html')}>Labs</a>
        </header>
        <main id="main" className="min-h-0 flex-1 overflow-auto p-6">
          <div className="max-w-[60ch] space-y-3">
            <p className="text-sm text-muted">{level.title} · about {info.minutes} minutes</p>
            <h1 className="text-2xl font-semibold tracking-[-.02em]">{info.title}</h1>
            <p>{info.idea}</p>
            <noscript>This lab needs JavaScript.</noscript>
            {failed ? <p role="alert">The lab did not load. Check your connection and reload the page.</p> : <p className="text-sm text-muted">Loading the lab…</p>}
          </div>
        </main>
      </div>
    );
  };
}
