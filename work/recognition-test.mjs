import assert from 'node:assert/strict';
import { correction } from './coach.js';
import { tricks } from './motion.js';
import { recognize, missAdvice } from './recognition.js';
const caught = (spin,roll) => recognize({caught:true,caughtSpin:spin,caughtRoll:roll});
assert.equal(recognize({spin:2,roll:1}),null);
assert.equal(recognize({caught:true,caughtSpin:0.5,caughtRoll:1}),null);
for (const [i,tr] of tricks.entries()) {
  const landed = caught(tr.spin || 0,tr.roll || 0);
  assert.equal(landed.idx,i);
  assert.equal(landed.name,tr.name);
  assert.equal(landed.value,[360,400,620,315,250,490,495,675][i]);
}
for (const [spin,roll,name] of [
  [-1,0,'Frontside shove-it'], [-1,1,'Hardflip'], [-1,-1,'Varial heelflip'],
  [1,-1,'Inward heelflip'], [0,-2,'Double heelflip'], [2,2,'360 double flip'],
  [3,1,'BS 540 flip'], [-4,-2,'FS 720 double heelflip'], [-2,-1,'Laser flip'],
  [-7,5,'FS 1260 5× kickflip'],
]) {
  const r = caught(spin,roll);
  assert.equal(r.name,name);
  assert.equal(r.idx,-1);
}
assert.equal(caught(2,1).detail,'BS 360° · 1 kickflip');
assert.equal(caught(-4,-2).detail,'FS 720° · 2 heelflips');
const keys = new Set();
for (let i=-12;i<=12;i++) for (let j=-8;j<=8;j++) {
  const r = caught(i,j);
  const nose = recognize({caught:true,caughtSpin:i,caughtRoll:j},true);
  assert.equal(nose.idx,r.idx);
  assert.equal(nose.value,r.value);
  assert.ok(nose.nollie && !keys.has(nose.key) && nose.key !== r.key);
  assert.match(nose.name,/^Nollie( |$)/);
  keys.add(nose.key);
  assert.ok(r.name && r.detail && r.value>0);
  assert.ok(!keys.has(r.key));
  keys.add(r.key);
}
for (const [spin,roll,name] of [[0,0,'Nollie'],[1,0,'Nollie shove-it'],[2,1,'Nollie tre flip'],
  [-1,1,'Nollie hardflip'],[-4,-2,'Nollie FS 720 double heelflip']]) {
  assert.equal(recognize({caught:true,caughtSpin:spin,caughtRoll:roll},true).name,name);
}
assert.match(missAdvice({spin:312/180,roll:0.94}).tip,/312°.*0.94.*tail/);
assert.match(missAdvice({spin:0.006,roll:0.79}).tip, /Flick farther/);
assert.equal(missAdvice({spin:0,roll:-1.22}).label,'Over-rotated');
assert.equal(missAdvice({spin:2,roll:1.4,hadPass:true}).label,'Too late');
assert.match(correction(tricks[7], caught(0,1), { input:{ roll:2 } }), /Catch the second/);
assert.match(correction(tricks[7], caught(0,1), { input:{ roll:1 } }), /Flick farther/);
assert.match(correction(tricks[7], caught(0,3)), /shorten/);
assert.match(correction(tricks[1], caught(0,-2)), /Shorten/);
assert.match(correction(tricks[2], caught(-2,1)), /heels/);
console.log('PASS', keys.size, 'distinct signed trick identities, drill equivalence, naming and misses');
