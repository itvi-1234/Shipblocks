import { useEffect, useState } from 'react';
import { url } from '../lib/url.ts';
import { isOpen, labFile, LABS, LEVELS, OUTSIDE } from '../labs/list.ts';
import { readProgress, stateOf } from '../labs/progress.ts';
import type { LabState } from '../labs/progress.ts';
import '../styles/labs-list.css';

const WORDS: Record<LabState, string> = { new: 'Not started', started: 'In progress', passed: 'Passed', helped: 'Passed with help' };

function Lock() {
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><rect x="3" y="7" width="10" height="6.5" rx="1.5" /><path d="M5 7V5a3 3 0 0 1 6 0v2" /></svg>;
}

export function LabsPage() {
  // Only the browser knows what is done.
  const [states, setStates] = useState<Record<string, LabState>>({});
  useEffect(() => {
    const read = (): void => {
      let s: Storage | null = null;
      try { s = window.localStorage; } catch { /* nothing is kept */ }
      setStates(Object.fromEntries(LABS.map((l) => [l.id, stateOf(readProgress(s, l.id))])));
    };
    read();
    // Back from a lab with the Back button of the browser.
    window.addEventListener('pageshow', read);
    return () => window.removeEventListener('pageshow', read);
  }, []);
  const at = (id: string): LabState => states[id] ?? 'new';
  const done = (id: string): boolean => at(id) === 'passed' || at(id) === 'helped';
  return (
    <div className="wrap labs">
      <header className="labs__head">
        <h1>Labs</h1>
        <p className="lead">Learn one idea at a time. Do a few small steps, then build or repair a workflow. The page checks your answer in your browser. Nothing runs on GitHub.</p>
      </header>
      {LEVELS.map((level) => {
        const open = level.labs.filter((l) => isOpen(l.id)), whole = open.length === level.labs.length;
        const count = open.filter((l) => l.id !== OUTSIDE), ready = count.filter((l) => done(l.id)).length, help = count.filter((l) => at(l.id) === 'helped').length;
        return (
          <section className="labs__level" key={level.id} aria-labelledby={'level-' + level.id}>
            <div className="labs__title">
              <h2 id={'level-' + level.id}>{level.title}</h2>
              <p>{level.about}</p>
              <span className={'labs__badge' + (whole && ready === count.length ? ' is-done' : '')}>
                {!open.length ? 'Coming soon' : whole && ready === count.length ? 'Level done' : `${ready} of ${count.length} passed`}{help ? `, ${help} with help` : ''}
              </span>
            </div>
            <ul className="labs__grid" role="list">
              {level.labs.map((l) => (!isOpen(l.id) ? (
                <li key={l.id}>
                  <div className="labs__card is-locked">
                    <h3>{l.title}</h3>
                    <p>{l.idea}</p>
                    <span className="labs__meta"><span className="labs__lock"><Lock />Coming soon</span></span>
                  </div>
                </li>
              ) : (
                <li key={l.id}>
                  <a className="labs__card" href={url(labFile(l.id))}>
                    <h3>{l.title}</h3>
                    <p>{l.idea}</p>
                    <span className="labs__meta">
                      <span>{l.minutes} min</span><span>{l.work.join(', ')}</span>
                      <span className={'labs__state is-' + at(l.id)}>{WORDS[at(l.id)]}</span>
                    </span>
                  </a>
                </li>
              )))}
            </ul>
          </section>
        );
      })}
      <p className="labs__note">{LABS.every((l) => isOpen(l.id)) ? 'You can do the labs in any order.' : 'The labs with a lock open later.'} What you did is kept only in this browser.</p>
    </div>
  );
}
