// A double click on the canvas zooms in on that point, and a second one goes back.
import { builderTest, sleep } from './lib.mjs';

await builderTest('zoom', async (p, ok) => {
  const view = () => p.eval(`document.querySelector('[data-world]').style.transform`), pct = () => p.text('.bld__pct');
  const twice = async (x, y) => {
    await p.move(x, y);
    for (const clickCount of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount });
    await sleep(350);
  };
  const c = await p.r('[data-canvas]'), mid = { x: c.x + c.w / 2, y: c.y + c.h / 2 }, was = await view(), at = await pct();

  // On a block: it comes to the middle.
  let b = await p.r('.bnode[data-id="n5"]');
  await twice(b.cx, b.cy);
  b = await p.r('.bnode[data-id="n5"]');
  ok(await pct() === '150%' && Math.abs(b.cx - mid.x) < 3 && Math.abs(b.cy - mid.y) < 3, 'a double click on a block zooms in on it: ' + at + ' to ' + await pct());
  await p.shot('zoom-in');
  await twice(mid.x, mid.y);
  ok(await view() === was, 'a second one goes back to the same view');

  // On an empty place.
  await twice(c.x + 30, c.y + 200);
  ok(await pct() === '150%', 'an empty place works too');
  await twice(c.x + 30, c.y + 200);
  ok(await view() === was, 'and goes back');

  // After a change of the blocks it shows them all.
  await twice(mid.x, c.y + 20);
  await p.pick(await p.eval(`[...document.querySelectorAll('.bnode')].find((e)=>{const r=e.getBoundingClientRect(),q=document.querySelector('[data-canvas]').getBoundingClientRect();return r.top>q.top&&r.bottom<q.bottom})?.dataset.id`), false);
  await p.eval(`document.querySelector('.bpal__item[data-type="runCommand"]:not(.is-blocked)')?.click(); 1`); await sleep(200);
  await p.key('Escape', 'Escape', 27);
  await twice(c.x + 12, c.y + c.h - 12);
  ok(await p.eval(`(()=>{const q=document.querySelector('[data-canvas]').getBoundingClientRect();return [...document.querySelectorAll('.bnode')].every((e)=>{const r=e.getBoundingClientRect();return r.top>=q.top&&r.bottom<=q.bottom})})()`), 'after a change it shows every block');

  // Things with a click of their own do not zoom.
  const now = await view(), dot = await p.r('.bnode [data-port="out"]');
  await twice(dot.cx, dot.cy);
  ok(await view() === now, 'a double click on a dot does not zoom');
  await p.key('Escape', 'Escape', 27);
});
