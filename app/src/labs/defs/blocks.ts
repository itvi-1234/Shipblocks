import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { above, all, find, no, PASS, plays, runs, valid, when } from '../checks.ts';
import type { Find } from '../checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

const START: Item = ['start', { workflowName: 'Test', fileName: 'test.yml', branches: 'main', onPR: true, onManual: true, defaultBranch: 'main' }];
const CODE: Item = ['checkout'], TESTS = './run-tests.sh', NPM = 'npm test';
const command: Find = { type: 'runCommand' }, node: Find = { type: 'setupNode' }, packages: Find = { type: 'npmCi' };
const at = (what: string) => (c: BuilderCase): { node?: string } => ({ node: c.graph.nodes.find((n) => n.type === what)?.id });
const has = (c: BuilderCase, type: string): boolean => c.graph.nodes.some((n) => n.type === type);
// The block that runs a command is joined, right below the one that gets the code.
const joined = (c: BuilderCase): boolean => find(c, command).some((n) => find(c, { type: 'checkout' }).some((o) => c.graph.edges.some((e) => e.from === o.id && e.to === n.id)));

function allJoined(c: BuilderCase): Line {
  const loose = c.graph.nodes.find((n) => n.type !== 'start' && !c.result.jobOf[n.id]);
  return loose ? no(`The block **${c.env.b.known(loose.type) ? c.env.b.BLOCKS[loose.type].title : 'Unknown block'}** is not joined, so it does not run.`) : PASS;
}
function once(c: BuilderCase): Line {
  for (const type of ['checkout', 'setupNode', 'npmCi', 'runCommand'] as const) {
    const n = c.graph.nodes.filter((x) => x.type === type).length;
    if (n !== 1) return no(`The block **${c.env.b.BLOCKS[type].title}** is there ${n} times.`);
  }
  return PASS;
}

export function make(env: Env): Lab {
  const flow = (...list: Item[]) => blocks(env, [START, CODE, ...list]);
  return {
    id: 'blocks',
    why: 'On this site you build with blocks, and the blocks write the file for GitHub. In this lab you try every button that you need for the other labs. You cannot break anything here.',
    words: [
      { word: 'Workflow', means: 'A list of things GitHub does for you, such as running your tests.' },
      { word: 'Block', means: 'One thing on that list. Each block does one small job.' },
      { word: 'Canvas', means: 'The big area with dots. Your blocks are there.' },
      { word: 'Line', means: 'It joins two blocks. The lower block runs after the upper one.' },
      { word: 'Settings', means: 'What you can change in a block. Click a block and press **Show settings**.' },
      { word: 'Command', means: 'A short order for a computer, such as `npm test`.' },
    ],
    blocks: ['checkout', 'setupNode', 'npmCi', 'runCommand'],
    learn: [
      {
        text: 'Look at the big area with dots. It is called the **canvas**. There are two blocks on it.\n**Start** is the first block of every workflow. It says when GitHub begins.\n**Check out code** gets your code from GitHub. Nearly every workflow needs it, because the other blocks work with your code.\nIn the labs, the thing to press next has a **purple** frame. Now it is around **Check out code**.\nClick that block. It gets a blue frame. That means: you chose this block.\nNow press **Show settings**, at the top right of the canvas. A card opens. The top of the card says what the block does. You do not need the boxes below it now.',
        work: { kind: 'builder', start: flow() },
        show: [{ block: 'checkout' }, { button: 'settings' }],
        look: 'click the block **Check out code**, then press **Show settings**.',
        sees: (c) => !!c.builder?.screen?.card && c.builder.graph.nodes.some((n) => n.type === 'checkout' && n.id === c.builder!.screen?.block),
      },
      {
        text: 'Close the card with the cross in its corner. The card comes only when you ask for it.\nNow read the last line on the block **Check out code**. It says: needs nothing → **code**.\nBefore the arrow is what the block needs from the blocks above it. After the arrow is what it gives to the blocks below it.',
        show: [{ button: 'close' }, { block: 'checkout' }],
        pick: { ask: 'What does **Check out code** give to the blocks below it?', options: ['Nothing.', 'Your code.', 'A new computer.'], right: 1, why: 'Yes. A block below it can now use your code.' },
      },
      {
        text: 'Let us add a block. **Run a command** does one thing that you write down, for example start your tests.\nFirst click **Check out code** on the canvas, so that it has the blue frame.\nThen click **Run a command** in the list of blocks on the left.\nThe new block comes below the block with the blue frame. A line joins them.\nSome blocks in the list are grey. They do not fit there now. The small text says why.',
        show: [{ block: 'checkout' }, { add: 'runCommand' }],
        look: 'click **Check out code**, then **Run a command** in the list.',
        sees: (c) => !!c.builder && joined(c.builder),
      },
      {
        text: `Look below the canvas. There is a yellow dot, and it says that there is 1 thing to check. Yellow means: look at this again. Here the new block has a command that does not fit.\nClick **Run a command** on the canvas and press **Show settings**. In the card, find the box **Command**. Remove the text there and write \`${TESTS}\`.\nThat is the name of a small file in our project. It runs the tests.\nThe dot is green now.`,
        show: [{ block: 'runCommand' }, { field: 'Command' }],
        look: `write \`${TESTS}\` in the box **Command**.`,
        sees: (c) => !!c.builder && find(c.builder, { command: TESTS }).length > 0,
      },
      {
        text: 'Now press **Play** at the top. The blocks light up one after the other, from top to bottom. A green block is done.\nA bar below the blocks says what happens now. Its arrows go one step back or forward. **Open log** shows the whole story.\nThis is only a preview. Nothing runs on GitHub.',
        show: [{ button: 'play' }],
        look: 'press **Play** and wait until all blocks are done.',
        sees: (c) => !!c.builder?.play?.done && find(c.builder, command).some((n) => c.builder!.play!.status[n.id] === 'ok'),
      },
      {
        text: 'The line is important. Let us see what happens without it.\nClick the line between **Check out code** and **Run a command**. A small card opens. Press **Remove line**, or the key **Enter**.\nLook at **Run a command**. Its frame has gaps now, and it says **Not joined**. A block that is not joined does not run.',
        show: [{ line: ['checkout', 'runCommand'] }, { button: 'remove line' }],
        look: 'remove the line above **Run a command**.',
        sees: (c) => !!c.builder && has(c.builder, 'runCommand') && !find(c.builder, command).length,
      },
      {
        text: 'Now draw the line again.\nEach block has a small circle at the bottom. Press the mouse on the circle of **Check out code**. Hold it, and go to **Run a command**. Then let go.\nIs that hard? There is an easier way. Click the circle one time. Then click **Run a command**.',
        show: [{ circle: 'checkout' }, { block: 'runCommand' }],
        look: 'join **Check out code** and **Run a command** with a line.',
        sees: (c) => !!c.builder && joined(c.builder),
      },
      {
        text: 'You can move a block. Press the mouse on it, hold it and pull it to another place. The line comes with it.\nDoes it look untidy now? At the top, beside the two arrows, is a button with small lines. It puts the blocks in neat rows.\nTry both. Then answer the question.',
        show: [{ block: 'runCommand' }, { button: 'tidy' }],
        pick: { ask: 'You move **Run a command** far to the left. What changes when it runs?', options: ['It runs first now.', 'It does not run any more.', 'Nothing. Only the lines say what runs after what.'], right: 2, why: 'Yes. The place of a block is only for your eyes. The lines make the order.' },
      },
      {
        text: 'Everybody makes mistakes. So let us make one.\nClick **Run a command** and press **Show settings**. Go down in the card and press **Remove block**. The block is gone.\nNow press **Undo**. It is the arrow to the left, at the top. The block comes back, with its command and its line.\nThe arrow beside it does the opposite. It is called **Redo**.',
        show: [{ block: 'runCommand' }, { button: 'remove block' }, { button: 'undo' }],
        look: 'remove **Run a command**, then press **Undo**.',
        sees: (c) => !!c.builder?.screen?.undone && joined(c.builder),
      },
      {
        text: 'Here is a new example. **Install npm packages** downloads code from other people that your project uses. For that it needs Node.js, a program that runs JavaScript.\nThe block has a red frame. Red means: this cannot work yet. The bar below the canvas also says that there is 1 thing to fix. Click that bar to read it.\n**Set up Node.js** puts Node.js on the computer. It must be above **Install npm packages**.\nClick **Check out code**. Then click **Set up Node.js** in the list. The new block goes in the middle, and the red frame goes away.',
        work: { kind: 'builder', start: flow(['npmCi']) },
        show: [{ block: 'checkout' }, { add: 'setupNode' }],
        look: 'add **Set up Node.js** between the two blocks.',
        sees: (c) => !!c.builder && above(c.builder, node, packages).mark === 'pass' && valid(c.builder).mark === 'pass',
      },
      {
        text: 'The list on the left is short in the labs. It shows only the blocks that you need. There are many more.\nPress **Show all blocks** below the list. Or write a word in **Search**.\nWrite `cache` in **Search** now. Then put the mouse on the block **Cache** and wait, but do not click. A small card says what the block does.\nNo mouse? Then read this: Cache keeps downloaded packages for the next run.',
        show: [{ button: 'search' }],
        pick: { ask: 'When do you need the block **Cache**?', options: ['When downloading the packages takes too long.', 'When a test fails.', 'When you want to remove a block.'], right: 0, why: 'Yes. The packages are kept, so the next run is faster.' },
      },
      {
        file: true,
        text: 'On the right you see a file. The blocks wrote it for you. This file is what GitHub reads.\nClick a block and look at the file. The lines of that block turn blue.\nFor your own project you press **Copy** above the file. You put the text in a file in the folder `.github/workflows`. The name of the folder must be exactly that. The line above the file shows the full name.\nYou can close the panel with the small arrow at its top.',
        show: [{ block: 'checkout' }],
        pick: { ask: 'You change a setting in a block. What happens to the file?', options: ['Nothing. You must change it yourself.', 'It changes too, at once.', 'It changes after you press **Play**.'], right: 1, why: 'Yes. The blocks and the file always say the same.' },
      },
    ],
    goodToKnow: [
      'You cannot find your blocks? Press **Show all**, below the canvas on the right.',
      'The mouse wheel moves the canvas. The buttons **+** and **−** make it bigger or smaller.',
      '**Ctrl** and **Z** together is the same as **Undo**. On a Mac it is **Cmd** and **Z**.',
      'Your work is kept in this browser. You can close the page and go on tomorrow.',
      'On a phone the list, the canvas and the file are three tabs.',
    ],
    parts: [{
      kind: 'builder',
      story: `Somebody began a workflow and went home. The blocks are in the wrong places. Put them in the right order.\nAll blocks go in one row, one below the other:\nFirst **Start**, then **Check out code**.\nThen **Set up Node.js**, which puts Node.js on the computer.\nThen **Install npm packages**, which needs Node.js.\nAt the end **Run a command**. It runs the tests with \`${NPM}\`, and the tests need the packages.\nAll blocks are already there. Each one is there one time, and that is enough.\nOne tip: a line can be in your way. Remove it first, then draw the new one.`,
      start: flow(['npmCi'], ['setupNode', {}, []], ['runCommand', { name: 'Run the tests', command: 'echo hello' }, []]),
      answer: flow(['setupNode'], ['npmCi'], ['runCommand', { name: 'Run the tests', command: NPM }]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'No block has a red frame.', check: valid, hints: ['A red frame means that something is missing above the block.', 'Click the bar below the canvas. It says which block has the problem.', 'Remove the line between **Check out code** and **Install npm packages**. Then put **Set up Node.js** between them.'] },
        { id: 'joined', kind: 'order', text: 'Every block is joined.', check: allJoined, where: (c) => ({ node: c.graph.nodes.find((n) => n.type !== 'start' && !c.result.jobOf[n.id])?.id }), hints: ['A block that is not joined does not run.', 'Look for a block that says **Not joined**.', 'Click the small circle at the bottom of the block that comes before it. Then click the block that is not joined.'] },
        { id: 'command', kind: 'play', text: `**Run a command** runs \`${NPM}\`.`, check: (c) => all(when(c.graph.nodes.some((n) => n.type === 'runCommand' && runs(String((n.props as { command?: unknown }).command ?? ''), NPM)), `No **Run a command** block has the command \`${NPM}\`.`), () => plays(c, 'push', 'pass', [[{ command: NPM }, 'ok']])), where: at('runCommand'), hints: ['The block has a command that only says hello.', 'Click **Run a command**, press **Show settings** and look for the box **Command**.', `Remove the text in **Command** and write \`${NPM}\`. Then join the block.`] },
        { id: 'order', hidden: true, kind: 'order', text: 'The tests begin. The packages must be there already.', check: (c) => above(c, packages, { command: NPM }), where: at('runCommand'), hints: ['Read the order in the task again. What do the tests need?', 'Look at the block above **Run a command**. Is it the right one?', 'Put **Run a command** at the very end, below **Install npm packages**.'] },
        { id: 'once', hidden: true, kind: 'keeps', text: 'Somebody counts the blocks. Each one is there one time.', check: once, hints: ['More blocks are not always better. The computer does everything that is there.', 'Look at the names of all blocks. Is one of them there two times?', 'Click the block that you do not need, press **Show settings** and then **Remove block**.'] },
      ],
    }],
  };
}
