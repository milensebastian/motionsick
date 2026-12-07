import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DesktopMotion, relayOrigin, synchronizeEpoch } from '../src/desktop/model.ts';
import { MotionFilter } from '../src/motion.ts';
import { defaults } from '../src/preferences.ts';
import type { Sample } from '../shared/protocol.ts';
const packet:Sample={acceleration:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},orientation:{alpha:0,beta:0,gamma:0},gravityIncluded:false,screenAngle:0,timestamp:0,seq:0};
function ready(){const m=new DesktopMotion();m.connection(true);m.presence(true);m.sample(packet,1);m.calibrate(1);for(let i=1;i<=40;i++)m.sample({...packet,seq:i},i*40);assert(m.ready);return m;}

test('native heartbeat recovers a missed startup event and never replays older epochs',()=>{
 const m=ready();m.start();let epoch=synchronizeEpoch(m,0,1);
 assert.equal(epoch,1);assert(!m.active);assert(!m.ready);
 const running=ready();running.start();
 assert.equal(synchronizeEpoch(running,2,1),2);assert(running.active);
 assert.equal(synchronizeEpoch(running,2,2),2);assert(running.active);
 assert.equal(synchronizeEpoch(running,2,NaN),2);assert(running.active);
});
test('desktop reuses the browser MotionFilter exactly',()=>{const m=ready(),filter=new MotionFilter();assert(m.filter instanceof MotionFilter);filter.calibrate();for(let i=1;i<=40;i++)filter.process(packet,defaults,i*40);const moved={...packet,seq:41,acceleration:{x:3,y:1,z:0}};m.sample(moved,1640);assert.deepEqual(m.cue,filter.process(moved,defaults,1640));});
test('desktop start stop and pause never start without calibration',()=>{const m=new DesktopMotion();assert.equal(m.start(),false);const r=ready();assert(r.start());r.pause();assert(!r.active);assert(r.start());r.stop();assert(!r.active);assert.deepEqual(r.cue,{x:0,y:0,roll:0});});
test('stale readings clear calibration and disallow automatic restart',()=>{const m=ready();m.start();m.tick(3200,0);assert(!m.active);assert(!m.ready);m.sample({...packet,seq:41},3300);assert.equal(m.start(),false);});
test('reconnection requires fresh calibration and explicit start',()=>{const m=ready();m.start();m.connection(false);assert(!m.active);m.connection(true);m.sample({...packet,seq:0},2000);assert(!m.ready);assert(!m.active);});

test('phone reconnection accepts its restarted sequence but requires recalibration',()=>{const m=ready();m.start();m.presence(false);m.presence(true);assert(m.sample({...packet,seq:0},2000));assert(!m.active);assert(!m.ready);assert(m.calibrate(2000));});
test('expiration and shutdown revoke ready state',()=>{const m=ready();m.expiresAt=100;m.start();m.tick(1650,101);assert(!m.active);assert(!m.connected);assert(!m.ready);m.shutdown();assert.equal(m.status,'stopped');});
test('invalid and duplicate payloads do not extend stream freshness',()=>{const m=ready();const previous=m.lastSample;assert(!m.sample({...packet,seq:41,acceleration:{x:Infinity,y:0,z:0}},2000));assert(!m.sample({...packet,seq:1},2100));assert.equal(m.lastSample,previous);});
test('desktop rejects unsafe relay URLs and accepts explicit HTTPS or loopback origins',()=>{assert.equal(relayOrigin('https://relay.example/'),'https://relay.example');assert.equal(relayOrigin('http://127.0.0.1:3001'),'http://127.0.0.1:3001');for(const url of ['http://relay.example','https://user:secret@relay.example','https://relay.example/path','javascript:alert(1)'])assert.throws(()=>relayOrigin(url));});
