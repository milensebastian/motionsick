import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, MotionFilter, rotateXY } from '../src/motion.ts';
import type { Sample } from '../shared/protocol.ts';
const base:Sample={acceleration:{x:0,y:0,z:9.81},gravityIncluded:true,rotation:{x:0,y:0,z:0},orientation:{alpha:0,beta:0,gamma:0},screenAngle:0,timestamp:0,seq:0};
function calibrated(){const f=new MotionFilter();f.calibrate();for(let i=0;i<40;i++)f.process(base,defaults,i*40);assert.equal(f.calibrated,true);return f;}
test('calibration removes static gravity and motion is bounded and smoothed',()=>{const f=calibrated();assert.deepEqual(f.process(base,defaults,1600),{x:0,y:0,roll:0});const moved={...base,acceleration:{x:30,y:0,z:9.81}};const cue=f.process(moved,defaults,1640);assert(cue.x>0&&cue.x<1);for(let i=0;i<100;i++){const v=f.process(moved,defaults,1680+i*40);assert(Math.abs(v.x)<=1);}});
test('screen orientation rotates axes and invalidates calibration',()=>{const v=rotateXY(1,0,90);assert(Math.abs(v.x)<1e-10);assert.equal(v.y,1);const f=calibrated();assert.deepEqual(f.process({...base,screenAngle:90},defaults,1700),{x:0,y:0,roll:0});assert.equal(f.calibrated,false);});
test('axis remapping and inversion affect cue direction',()=>{const f=calibrated();const c=f.process({...base,acceleration:{x:0,y:4,z:9.81}},{...defaults,horizontal:'y',invertX:true},1700);assert(c.x<0);});
test('orientation wrap at 180 degrees does not create a large horizon jump',()=>{const f=new MotionFilter();f.calibrate();for(let i=0;i<40;i++)f.process({...base,orientation:{alpha:0,beta:0,gamma:i%2?179:-179}},defaults,i*40);assert(Math.abs(f.process({...base,orientation:{alpha:0,beta:0,gamma:180}},defaults,1700).roll)<.1);});

test('gravity source changes invalidate the stationary baseline',()=>{const f=calibrated();assert.deepEqual(f.process({...base,gravityIncluded:false,acceleration:{x:0,y:0,z:0}},defaults,1700),{x:0,y:0,roll:0});assert.equal(f.calibrated,false);});
test('equivalent screen angles preserve calibration',()=>{const f=new MotionFilter();f.calibrate();for(let i=0;i<40;i++)f.process({...base,screenAngle:-90},defaults,i*40);f.process({...base,screenAngle:270},defaults,1700);assert.equal(f.calibrated,true);});
test('portrait and both landscape orientations normalize acceleration consistently',()=>{
  for(const angle of [0,90,180,270,-90]){const f=new MotionFilter();f.calibrate();for(let i=0;i<40;i++)f.process({...base,screenAngle:angle},defaults,i*40);const device=rotateXY(3,0,-angle);const c=f.process({...base,screenAngle:angle,acceleration:{...device,z:9.81}},defaults,1700);assert(c.x>0);assert(Math.abs(c.y)<1e-10);}
});
test('gyroscope mapping follows selected depth axis and inversion',()=>{const f=calibrated();const c=f.process({...base,rotation:{x:0,y:0,z:90}},{...defaults,horizontal:'z',invertX:true},1700);assert(c.x<0);assert.equal(c.y,0);});
test('missing orientation does not fabricate a horizon rotation',()=>{const f=new MotionFilter();f.calibrate();for(let i=0;i<40;i++)f.process({...base,orientation:{alpha:0,beta:20,gamma:30}},defaults,i*40);assert.equal(f.process({...base,orientation:{alpha:null,beta:null,gamma:null}},defaults,1700).roll,0);});
