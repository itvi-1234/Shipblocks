// The shapes of a lab. Types only: nothing here runs.
import type { Builder } from '../builder/core/compile.ts';
import type { BlockType, CompileResult, Graph, Pin } from '../builder/core/types.ts';
import type { PlayStatus } from '../builder/ui/contract.ts';
import type { EventId, Workflow } from '../builder/play/events.ts';
import type { PlayJob } from '../builder/play/plan.ts';
import type { Report, RuleId } from '../check/rules.ts';
import type { Yaml } from '../check/parse.ts';

// repo (owner/name) -> its newest release and the full commit id. Made when the site is built.
export type Versions = Readonly<Record<string, Pin>>;
// What a lab and its grader get from outside, so they stay pure.
export interface Env { b: Builder; Y: Yaml; versions: Versions }

// ---------- results ----------
// cannot: the preview cannot decide. It is not a pass.
export type Mark = 'pass' | 'no' | 'cannot';
// why: one sentence on what happened, not on what to change. Empty for a pass.
export interface Line { mark: Mark; why: string }
export type CheckKind =
  | 'valid' | 'starts' | 'order' | 'side by side' | 'same job' | 'play' | 'file' | 'rule' | 'keeps' | 'cause' | 'setup';

// In every text of a lab, **x** is bold and `x` is code.
export interface Requirement<C> {
  id: string;
  kind: CheckKind;
  text: string;
  // Runs only when everything else is right. The learner never sees its text: when it fails, the
  // page shows its first hint. So the hint must help without the text. It asks only for what the
  // story says.
  hidden?: true;
  check(c: C): Line;
  // The idea, where to look, what to change.
  hints: readonly [string, string, string];
  // What hint 2 lights up: a block or a line (1-based).
  where?(c: C): { node?: string; line?: number } | null;
}

// ---------- what a check reads ----------
export interface LivePlay { event: EventId; fail: boolean; done: boolean; status: Record<string, PlayStatus> }
// Learn only: the block with open settings, and if the learner pressed Undo as the last change.
export interface Screen { block: string | null; undone: boolean; card: boolean }
export interface BuilderCase {
  env: Env;
  graph: Graph;
  result: CompileResult;
  flow: Workflow | null;
  jobs: PlayJob[];
  // The main file, as text and read as YAML ({} when there is none).
  text: string;
  doc: any;
  // Learn only: the preview run on screen.
  play: LivePlay | null;
  screen?: Screen;
}
export interface FileCase { env: Env; text: string; report: Report; doc: any }

// ---------- learn ----------
export interface Choice { ask: string; options: readonly [string, string, string]; right: 0 | 1 | 2; why: string }
// What is open beside a step. A step without one keeps what the step before it had.
export type LearnWork =
  | { kind: 'builder'; start: Graph }
  // report: show what the checker says under the text.
  | { kind: 'file'; name: string; text: string; report?: boolean }
  | { kind: 'log'; text: string };
// One thing on the page that gets a glow, so the learner finds it.
// close and empty are left out when no card is open, or when no block is selected. empty: an empty
// place on the canvas.
export type ShowButton = 'play' | 'event' | 'fail' | 'log' | 'undo' | 'redo' | 'tidy' | 'close' | 'empty' | 'settings' | 'remove block' | 'remove line' | 'show all' | 'problems' | 'search' | 'all blocks' | 'file' | 'copy';
export type Show =
  // A block on the canvas, by its type. n: which one, from 1, when there are more of that type.
  | { block: BlockType; n?: number }
  // The small circle at the bottom of a block.
  | { circle: BlockType; n?: number }
  // The line between two blocks.
  | { line: readonly [BlockType, BlockType] }
  // A block in the list of blocks.
  | { add: BlockType }
  | { button: ShowButton }
  // A box, list or tick in the settings of the open block, by its label.
  | { field: string }
  // The first line of the file or the log that holds this text.
  | { text: string };
export interface LearnStep {
  // What to press, in this order. Only the next one glows. When it is not on the page, the one
  // before it glows again (a closed card: the button that opens it). A step with a question shows only where to look.
  show?: readonly Show[];
  text: string;
  // The learner reads the file in this step: open its panel. It is closed in the other steps.
  file?: true;
  work?: LearnWork;
  // The step is over when the page sees this. look: what the learner does last, as a short order.
  look?: string;
  sees?(c: { builder?: BuilderCase; file?: FileCase }): boolean;
  pick?: Choice;
}

// ---------- test ----------
interface PartBase { story: string }
export interface BuilderPart extends PartBase { kind: 'builder'; start: Graph; answer: Graph; reqs: Requirement<BuilderCase>[] }
// notes: the rules the lab is about. After a check, findings of other rules are shown as notes.
export interface FilePart extends PartBase { kind: 'file'; notes?: RuleId[]; name: string; text: string; answer: string; reqs: Requirement<FileCase>[] }
export interface LabLog {
  id: string;
  // The rule of the explainer that knows it.
  rule: string;
  text: string;
  // The lines (1-based) that count as the error.
  from: number; to: number;
  // Three other rules of the same area.
  wrong: readonly [string, string, string];
  // For labs that need a mix of logs.
  group?: string;
}
export interface LogPart extends PartBase { kind: 'log'; pool: LabLog[]; count: number; atLeast?: Record<string, number>; hint: string }
export interface PickItem { id: string; text: string; code?: string }
export interface PickPart extends PartBase { kind: 'pick'; items: PickItem[]; answer: string[]; reqs: Requirement<string[]>[] }
export interface OrderPart extends PartBase { kind: 'order'; items: { id: string; text: string }[]; answer: string[]; reqs: Requirement<string[]>[] }
export type Part = BuilderPart | FilePart | LogPart | PickPart | OrderPart;

export interface Word { word: string; means: string }
export interface Lab {
  id: string;
  // Why a beginner needs this: two to four short sentences. Shown before the first step.
  why: string;
  // Every special word of the lab, in plain words. Shown with the steps and with the task.
  words: readonly Word[];
  // The blocks this lab needs. The list of blocks shows only these, with a button for the others.
  blocks?: readonly BlockType[];
  // Shown after the steps, before the test.
  goodToKnow?: string[];
  learn: LearnStep[];
  parts: Part[];
  // Final 1: no hints and no answer.
  noHelp?: boolean;
}

// One picked line and cause for each drawn log.
export interface LogPick { log: string; line: number | null; cause: string | null }
