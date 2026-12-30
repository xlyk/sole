// Exercise the public mobile UI and the adaptive renderer of the standalone build.
import { liveTuning, flickSensitivity, sweepSensitivity } from './controls.config.js';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel:'chrome', headless:true });
const errors = [];
const game = new URL('../outputs/SOLE.html#street', import.meta.url).href;
const landscape = {width:844, height:390};
const portrait = {width:390, height:844};
async function device(viewport, points = 5) {
  const p = await browser.newPage({
    isMobile:points>0, hasTouch:points>0, offline:true, viewport, deviceScaleFactor:1,
  });
  if (points) {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:points});
  }
  p.setDefaultTimeout(7000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => {
    if (m.type() === 'error' || /GL_INVALID|shader error|webgl:|context lost/i.test(m.text()))
      errors.push(m.text().slice(0,300));
  });
  return p;
}
async function checkGate(page, reason) {
  await page.waitForSelector('#deviceGate:modal');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.gate), reason);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#deviceGate:modal').isVisible(), 'Escape dismissed the device requirement');
}
try {
  for (const points of [0,1]) {
    const unsupported = await device(points ? landscape : {width:1440,height:900},points);
    await unsupported.goto(game);
    await checkGate(unsupported, 'desktop');
    await unsupported.waitForSelector('#deviceGate .deviceQR svg');
    await unsupported.close();
  }

  const p = await device(portrait);
  const tap = id => p.locator('#' + id).tap();
  const visible = id => p.locator('#' + id).isVisible();
  const time = () => p.locator('#seek').inputValue().then(Number);
  const screen = await p.context().newCDPSession(p);
  async function checkControls(selector, insets) {
    const issues = await p.evaluate(async ({selector, insets}) => {
      await Promise.all(document.getAnimations().filter(a => a.animationName === 'reveal').map(a => a.finished));
      const bad = [];
      for (const node of document.querySelectorAll(selector)) {
        const r = node.getBoundingClientRect();
        const name = node.id || node.textContent || node.title;
        if (r.width < 44 || r.height < 44) bad.push(name + ' smaller than 44px');
        if (r.left < insets.left || r.top < 0 ||
            r.right > innerWidth - insets.right || r.bottom > innerHeight - insets.bottom)
          bad.push(name + ' outside safe area');
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!node.contains(hit)) bad.push(name + ' blocked by ' + hit?.id);
      }
      return bad;
    }, {selector, insets});
    assert.deepEqual(issues, [], JSON.stringify(p.viewportSize()) + ' ' + selector);
  }
  async function checkRideCue(fields) {
    await p.waitForSelector('#thumbPads:not([hidden])');
    const failures = await p.evaluate(ids => {
      const rect = id => document.getElementById(id).getBoundingClientRect();
      const cue = rect('rideCue');
      const issues = [];
      if (cue.top < 0 || cue.bottom > innerHeight / 4 ||
          cue.left < rect('changeMode').right || cue.right > rect('settings').left) {
        issues.push('cue outside top bar');
      }
      for (const id of ids) {
        const r = rect(id);
        if (!r.width || !r.height || r.left < cue.left || r.right > cue.right ||
            r.top < cue.top || r.bottom > cue.bottom) issues.push(id + ' outside cue');
      }
      for (const id of ['frontPad', 'tailPad']) {
        const r = rect(id);
        const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (r.top < cue.bottom || target?.id !== 'ride') issues.push(id + ' obstructed');
      }
      return issues;
    }, fields);
    assert.deepEqual(failures, []);
  }
  async function turnBack() {
    await p.setViewportSize(landscape);
    await p.waitForSelector('#deviceGate', {state:'hidden'});
  }
  async function checkRotation(read) {
    await p.setViewportSize(portrait);
    await checkGate(p,'rotate');
    const at = await read();
    await p.waitForTimeout(450);
    assert.equal(await read(),at,'Game advanced behind the rotate prompt');
    await turnBack();
    return at;
  }
  await p.goto(game);
  await checkGate(p,'rotate');
  await p.keyboard.press('Space');
  await p.waitForTimeout(300);
  assert.equal(await time(),0);
  await turnBack();
  await p.waitForSelector('#load', {state:'hidden',timeout:25000});
  assert.ok(await visible('modeMenu') && !(await visible('ride')));
  assert.equal(await p.locator('#modeChoices button').count(),3);
  await tap('menuSettings');
  const selectedFps = () => p.locator('#fpsLimit .active[aria-pressed=true]').textContent();
  assert.deepEqual(await p.locator('#fpsLimit button').allTextContents(), ['30','60','120']);
  assert.equal(await selectedFps(), '60');
  await tap('fpsLimit button:last-child');
  await p.reload();
  await p.waitForSelector('#load', {state:'hidden',timeout:25000});
  await tap('menuSettings');
  assert.equal(await selectedFps(), '120', 'frame cap lost on reload');
  assert.equal(await visible('sensitivityTab'), liveTuning);
  if (liveTuning) {
    const values = () => p.locator('#sensitivityPanel input').evaluateAll(inputs => inputs.map(i => i.valueAsNumber));
    const defaults = [flickSensitivity, sweepSensitivity].map(gain => Math.round(gain * 100));
    await tap('sensitivityTab');
    assert.deepEqual(await values(), defaults);
    const changed = [];
    for (const [axis, initial] of [['flick', defaults[0]], ['sweep', defaults[1]]]) {
      const up = initial < 100;
      await p.getByRole('button', { name: (up ? 'Increase ' : 'Decrease ') + axis + ' sensitivity' }).tap();
      changed.push(initial + (up ? 1 : -1));
    }
    assert.deepEqual(await values(), changed);
    await checkRotation(time);
    assert.deepEqual(await values(), changed);
    await tap('settingsDone');
    await p.reload();
    await p.waitForSelector('#load', {state:'hidden',timeout:25000});
    await tap('menuSettings');
    await tap('sensitivityTab');
    assert.deepEqual(await values(), changed, 'sensitivity lost on reload');
    for (const axis of ['flick', 'sweep']) {
      const slider = p.locator('#' + axis + 'Sensitivity');
      await slider.fill('100');
      assert.ok(await p.getByRole('button', { name: 'Increase ' + axis + ' sensitivity' }).isDisabled());
      await slider.fill('0');
      assert.ok(await p.getByRole('button', { name: 'Decrease ' + axis + ' sensitivity' }).isDisabled());
    }
    assert.deepEqual(await values(), [0, 0]);
    await p.reload();
    await p.waitForSelector('#load', {state:'hidden',timeout:25000});
    await tap('menuSettings');
    await tap('sensitivityTab');
    assert.deepEqual(await values(), [0, 0], 'saved zero must survive reload');
    await tap('resetSensitivity');
    assert.deepEqual(await values(), defaults);
    assert.ok(await p.locator('#resetSensitivity').isDisabled());
    await tap('tuningBack');
    console.log('PASS live sensitivity, rotation, local save and reset');
  }
  await tap('rates button:nth-child(3)');
  await tap('guides');
  await checkRotation(time);
  assert.ok(await visible('settingsPanel'), 'Rotation dismissed the open settings panel');
  await tap('settingsDone');
  await tap('practice');
  await p.waitForSelector('#flickRing');
  await tap('changeMode');
  await tap('challenge');
  await checkRideCue(['name', 'phase', 'tip']);
  await p.setViewportSize({width:568, height:320});
  await checkRideCue(['name', 'phase', 'tip']);
  await tap('setOpener');
  await tap('fiveResume');
  await p.setViewportSize(landscape);
  assert.equal(await visible('paths'), false);
  await tap('settings');
  assert.equal(await visible('studySettings'),false);
  assert.equal(await p.locator('#rates .active').textContent(),'0.5×');
  assert.equal(await selectedFps(), '120');
  await tap('fpsLimit button:first-child');
  await tap('settingsDone');
  await tap('changeMode');
  await tap('practice');
  assert.equal(await p.locator('footer #picker, footer #coach').count(), 2);
  await tap('play');
  await p.waitForFunction(()=>Number(document.querySelector('#seek').value)>150);
  const demoPause = await checkRotation(time);
  assert.ok(demoPause > 0);
  await p.waitForFunction(at=>Number(document.querySelector('#seek').value)>at,demoPause);
  for (const [open,close] of [['settings','settingsDone'],['changeMode','practice'],['help','close']]) {
    await tap(open);
    const at = await time();
    await p.waitForTimeout(260);
    assert.equal(await time(), at);
    await tap(close);
    await p.waitForFunction(at=>Number(document.querySelector('#seek').value)>at,at);
  }
  await tap('rideAgain');
  // Full-screen and browser-height iPhones, Galaxy and Pixel layouts,
  // including symmetric cutouts, one-sided Android navigation and a tablet.
  for (const [width,height,left=0,right=0,bottom=0] of [
    [568,320], [667,375], [812,303,44,44,21], [852,393,59,59,21], [932,430,59,59,21],
    [640,360], [740,360], [802,293], [828,308], [915,412,0,30,16], [1024,768], [844,390],
  ]) {
    const insets = {left,right,bottom,top:0};
    await screen.send('Emulation.setSafeAreaInsetsOverride',{insets});
    await p.setViewportSize({width,height});
    await tap('changeMode');
    for (const name of ['practice','street','challenge']) assert.ok(await visible(name));
    await checkControls('.menuTools button:not([hidden]), #modeChoices button', insets);
    await tap('menuHelp');
    await tap('helpTopics button:last-child');
    assert.ok(await visible('howChallenge'));
    await checkControls('#helpTopics button, #close', insets);
    await tap('close');
    await tap('practice');
    await p.waitForSelector('#thumbPads:not([hidden])');
    await checkControls('#changeMode, .tools button, #eye, #showSwipes, #choose, #prev, #next, #stance, #play', insets);
    if (width === 568) {
      if (await p.locator('#showSwipes').getAttribute('aria-pressed') === 'false') await tap('showSwipes');
      await p.waitForSelector('#swipeDemo:not([hidden])');
      assert.equal(await p.locator('#phase').textContent(),'Flick + scoop');
      // Both prints must leave their own pads in the same visible frame.
      await p.waitForFunction(() => [['flickPrint','frontPad'], ['scoopPrint','tailPad']].every(([id, pad]) => {
        const thumb = document.getElementById(id);
        const ring = document.getElementById(pad);
        const distance = Math.hypot(thumb.x.baseVal.value - ring.cx.baseVal.value,
          thumb.y.baseVal.value - ring.cy.baseVal.value);
        return thumb.getClientRects().length && +getComputedStyle(thumb).opacity > 0.5 && distance > 10;
      }));
      await p.waitForSelector('#swipeDemo[hidden]', {state:'attached'});
      assert.equal(await p.locator('#showSwipes').getAttribute('aria-pressed'),'false');
      assert.equal(await p.locator('#phase').textContent(),'Two thumbs');
      // Tap the backdrop directly over First ollie. The same touch must
      // not click through and start that lesson.
      const lesson = await p.locator('#lesson').boundingBox();
      await tap('choose');
      await p.touchscreen.tap(lesson.x + lesson.width / 2, lesson.y + 10);
      assert.equal(await visible('trickList'),false);
      assert.equal(await p.locator('#name').textContent(),'Free skate');
    } else if (width === 667) {
      assert.equal(await visible('swipeDemo'), false, 'Returning to Practice repeated the hint');
      await p.emulateMedia({reducedMotion:'reduce'});
      await tap('showSwipes');
      await p.waitForSelector('#swipeDemo:not([hidden])');
      for (const id of ['flickPrint','scoopPrint']) assert.equal(await visible(id), false);
      assert.equal(await p.locator('#swipeDemo use[marker-end]:visible').count(), 2);
      await tap('showSwipes');
      assert.equal(await visible('swipeDemo'), false);
      await p.emulateMedia({reducedMotion:'no-preference'});
    }
    await tap('graphics');
    await checkControls('#fisheye, #photo, #skies button, #prints button, #detail button', insets);
    await tap('graphics');
    await tap('settings');
    await checkControls('#settingsDone, #nollie, #rates button, #fpsLimit button, #guides, #drawFoot', insets);
    assert.deepEqual(await p.locator('#settingsPanel').evaluate(el =>
      [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth]),[0,0]);
    if (liveTuning) {
      await tap('sensitivityTab');
      assert.deepEqual(await p.locator('#settingsPanel').evaluate(el =>
        [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth]),[0,0]);
    }
    await tap('settingsDone');
    for (const edge of ['last','first']) {
      if (edge === 'last') await tap('choose');
      else {
        // The instruction line is also part of the trick picker's touch target.
        const r = await p.locator('#tip').boundingBox();
        await p.touchscreen.tap(r.x + r.width/2, r.y + r.height/2);
      }
      await p.locator('#trickList button:first-child').waitFor();
      await checkControls('#trickList button', insets);
      await tap('trickList button:' + edge + '-child');
      assert.equal(await p.locator('#name').textContent(),edge==='last'?'Double kickflip':'Free skate');
    }
    await tap('play');
    await tap('labels button:nth-child(4)');
    await checkControls('#seek, #labels button, #rideAgain, #loop, #play', insets);
    await tap('rideAgain');
    await tap('changeMode');
    await tap('street');
    await checkControls('#launch, #runStance, #courses button, #streetRules button', insets);
    await tap('changeMode');
    await tap('challenge');
    await checkRideCue(['name','phase','tip']);
    await tap('setOpener');
    await tap('fiveResume');
    console.log('PASS menu and trick targets', width,height);
  }
  await tap('changeMode');
  await tap('street');
  await tap('launch');
  await p.waitForFunction(()=>document.body.dataset.scene==='ride');
  const readDistance = () => p.locator('#measure').textContent();
  await p.waitForFunction(()=>document.querySelector('#measure').textContent.includes('m'));
  await checkRideCue(['lineTrick', 'objective', 'runHint', 'measure', 'gauge']);
  console.log('PASS Challenge and Street prompts in top bar with both thumb targets clear');
  const streetPause = await checkRotation(readDistance);
  await p.waitForFunction(d=>document.querySelector('#measure').textContent!==d,streetPause);
  assert.equal(await p.evaluate(()=>document.body.dataset.scene),'ride');
  await tap('settings');
  assert.equal(await selectedFps(), '30');
  await tap('fpsLimit button:nth-child(2)');
  const distance = await readDistance();
  await p.waitForTimeout(450);
  assert.equal(await p.locator('#measure').textContent(),distance);
  await tap('settingsDone');
  await p.waitForFunction(d=>document.querySelector('#measure').textContent!==d,distance);
  await tap('changeMode');
  await tap('practice');
  assert.equal(await p.locator('#rideCue > *').count(), 0);
  await tap('settings');
  assert.equal(await selectedFps(), '60');
  console.log('PASS FPS limit saved across reload, Challenge, Street and Practice');
  console.log('PASS desktop handoff, rotate gate, pause and resume, demo, controls, Settings and Street');
  await p.close();

  // Synthetic clock for repeatable load windows. Wall-clock throughput is
  // separately measured with the real browser clock.
  const a = await device(landscape);
  await a.addInitScript(()=>{
    const pending=[];
    let t=0, drew=false;
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElements;
    gl.drawElements = function(...args) {
      drew = true;
      return draw.apply(this,args);
    };
    window.requestAnimationFrame = f=>pending.push(f);
    window.advance = (count,fps=60)=>{
      let rendered=0;
      for(let i=0;i<count;i++){
        drew=false;
        t+=1000/fps;
        for(const f of pending.splice(0))f(Math.round(t*10)/10);
        if(drew) rendered++;
      }
      return [document.querySelector('#ride').width,pending.length,rendered];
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
    const firstHint = !$('swipeDemo').hasAttribute('hidden');
    const transient = advance(9, 30);
    $('seek').value = 613;
    $('seek').dispatchEvent(new Event('input'));
    const duringFlip = advance(50, 30);
    $('rideAgain').click();
    const lower = advance(1, 30);
    return {start, full, firstHint, transient, duringFlip, lower};
  });
  assert.equal(widths.firstHint, !!(flickSensitivity && sweepSensitivity), 'First playable Free skate frame');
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
  // Count refreshes with actual WebGL work. A second at half trick speed
  // must advance the demo by 500 ms regardless of display or FPS limit.
  for (const [limit, hz] of [[30,120],[60,120],[120,120],[120,60],[60,90],[30,60]]) {
    const sample = await a.evaluate(async ([limit,hz])=>{
      const $ = id => document.getElementById(id);
      $('settings').click();
      const closed = new Promise(resolve => $('settingsPanel').addEventListener('close',resolve,{once:true}));
      [...$('fpsLimit').children].find(b=>+b.textContent===limit).click();
      $('settingsDone').click();
      await closed;
      $('detail').children[0].click();
      const [width,,first] = advance(1,hz);
      const [idleWidth,,idle] = advance(2*hz,hz);
      $('play').click();
      const [,pending,frames] = advance(hz,hz);
      const ms = $('seek').valueAsNumber;
      $('rideAgain').click();
      return {width,idleWidth,first,idle,pending,frames,ms};
    }, [limit,hz]);
    assert.equal(sample.first,1,'resume must render immediately');
    assert.equal(sample.pending,1);
    assert.equal(sample.idleWidth,sample.width,'Auto lowered resolution at the chosen cap');
    assert.equal(sample.idle,2*Math.min(hz,limit));
    assert.equal(sample.frames,Math.min(hz,limit));
    assert.ok(Math.abs(sample.ms-500)<=1, 'demo advanced '+sample.ms+' ms');
    console.log('PASS',limit,'FPS at',hz,'Hz',sample.frames,'renders in 1 s, demo',sample.ms,'ms');
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
