// Exercise the public mobile UI and the adaptive renderer of the standalone build.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel:'chrome', headless:true });
const errors = [];
const game = new URL('../outputs/SOLE.html#street', import.meta.url).href;
async function phone() {
  const p = await browser.newPage({
    isMobile:true, hasTouch:true, offline:true, viewport:{width:390, height:844}, deviceScaleFactor:1,
  });
  p.setDefaultTimeout(7000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => {
    if (m.type() === 'error' || /GL_INVALID|shader error|webgl:|context lost/i.test(m.text()))
      errors.push(m.text().slice(0,300));
  });
  return p;
}
try {
  const p = await phone();
  const tap = id => p.locator('#' + id).tap();
  const visible = id => p.locator('#' + id).isVisible();
  await p.goto(game);
  await p.waitForSelector('#load', {state:'hidden',timeout:25000});
  assert.ok(await visible('modeMenu') && !(await visible('ride')));
  assert.equal(await p.locator('#modeChoices button').count(),3);
  await tap('menuSettings');
  await tap('rates button:nth-child(3)');
  await tap('guides');
  await tap('settingsDone');
  await tap('practice');
  await p.waitForSelector('#flickRing');
  await tap('changeMode');
  await tap('challenge');
  await p.waitForSelector('#thumbPads:not([hidden])');
  assert.equal(await visible('paths'), false);
  await tap('settings');
  assert.equal(await visible('studySettings'),false);
  assert.equal(await p.locator('#rates .active').textContent(),'0.5×');
  await tap('settingsDone');
  await tap('changeMode');
  await tap('practice');
  await tap('play');
  const time = () => p.locator('#seek').inputValue().then(Number);
  await p.waitForFunction(()=>Number(document.querySelector('#seek').value)>150);
  for (const [open,close] of [['settings','settingsDone'],['changeMode','practice'],['help','close']]) {
    await tap(open);
    const at = await time();
    await p.waitForTimeout(260);
    assert.equal(await time(), at);
    await tap(close);
    await p.waitForFunction(at=>Number(document.querySelector('#seek').value)>at,at);
  }
  await tap('rideAgain');
  for (const [width,height] of [[844,390],[568,320],[320,568],[390,844]]) {
    await p.setViewportSize({width,height});
    await tap('changeMode');
    for (const name of ['practice','street','challenge']) assert.ok(await visible(name));
    await tap('practice');
    await tap('settings');
    assert.deepEqual(await p.locator('#settingsPanel').evaluate(el =>
      [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth]),[0,0]);
    await tap('settingsDone');
    for (const edge of ['last','first']) {
      await tap('choose');
      await tap('trickList button:' + edge + '-child');
      assert.equal(await p.locator('#name').textContent(),edge==='last'?'Double kickflip':'Kickflip');
    }
    console.log('PASS menu and trick targets', width,height);
  }
  await tap('changeMode');
  await tap('street');
  await tap('launch');
  await p.waitForFunction(()=>document.body.dataset.scene==='ride');
  await tap('settings');
  const distance = await p.locator('#measure').textContent();
  await p.waitForTimeout(450);
  assert.equal(await p.locator('#measure').textContent(),distance);
  await tap('settingsDone');
  await p.waitForFunction(d=>document.querySelector('#measure').textContent!==d,distance);
  console.log('PASS menu pause, demo, controls, Settings and Street');
  await p.close();

  // Synthetic clock for repeatable load windows. Wall-clock throughput is
  // separately measured with the real browser clock.
  const a = await phone();
  await a.addInitScript(()=>{
    const pending=[];
    let t=0;
    window.requestAnimationFrame = f=>pending.push(f);
    window.advance = (count,fps=60)=>{
      for(let i=0;i<count;i++){
        t+=1000/fps;
        for(const f of pending.splice(0))f(t);
      }
      return [document.querySelector('#ride').width,pending.length];
    };
  });
  await a.goto(game);
  await a.waitForFunction(()=>{advance(1);return document.querySelector('#load').hidden},null,
      {polling:70,timeout:25000});
  const widths = await a.evaluate(()=>{
    const $ = id => document.getElementById(id);
    const start = advance(2);
    $('practice').click();
    const full = advance(1);
    const transient = advance(9, 30);
    $('seek').value = 613;
    $('seek').dispatchEvent(new Event('input'));
    const duringFlip = advance(50, 30);
    $('rideAgain').click();
    const lower = advance(1, 30);
    return {start, full, transient, duringFlip, lower};
  });
  assert.equal(widths.start[1],0);
  assert.equal(widths.full[1],1);
  assert.equal(widths.full[0],widths.transient[0]);
  assert.equal(widths.full[0],widths.duringFlip[0]);
  assert.ok(widths.lower[0]<widths.full[0]);
  // Check that sustained smooth frames restore detail and stop at the original cap.
  const restore = await a.evaluate(()=>{
    const up = advance(570)[0], cap = advance(580)[0];
    document.getElementById('detail').children[2].click();
    const fast = advance(1)[0];
    return {up, cap, fast, fixed:advance(62,30)[0]};
  });
  assert.ok(restore.up>widths.lower[0]);
  assert.equal(restore.cap,widths.full[0]);
  assert.equal(restore.fast,restore.fixed);
  console.log('PASS Auto graphics under simulated load and recovery',widths,restore);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
