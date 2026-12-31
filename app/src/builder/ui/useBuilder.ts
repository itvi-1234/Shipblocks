// How the parts of the builder page read and change the store.
import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import type { CompileResult } from '../core/types.ts';
import type { BuilderActions, BuilderState } from './contract.ts';
import { withEdits } from './edits.ts';
import type { AppStore } from './store.ts';

export const BuilderContext = createContext<AppStore | null>(null);

export function useStore(): AppStore {
  const store = useContext(BuilderContext);
  if (!store) throw new Error('useStore: no BuilderContext above this component');
  return store;
}

// pick must return a stable value: something held in the state, or a plain string, number or boolean.
export function useBuilder<T>(pick: (s: BuilderState) => T): T {
  const store = useStore();
  const read = () => pick(store.getState());
  return useSyncExternalStore(store.subscribe, read, read);
}

// The result with the files as the user will copy them: with the changes made by hand.
export function useFiles(): CompileResult {
  const result = useBuilder((s) => s.result), edits = useBuilder((s) => s.edits);
  return useMemo(() => withEdits(result, edits), [result, edits]);
}

export function useActions(): BuilderActions {
  return useStore().actions;
}
