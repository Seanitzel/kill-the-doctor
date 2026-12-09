import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {MoveGesture} from '../src/mobile/move-gesture.js';
import {SmokePlume} from '../src/game/smoke-plume.js';
import {addStairwell} from '../src/game/stairs.js';
import {makeLayout} from '../src/game/layout.js';
import {patientPages} from '../src/game/hospital-announcements.js';
import {countryVoice} from '../src/game/country-voices.js';
import {hospitalSim,disposeSim} from './helpers/hospital-sim.js';

test('joystick strength follows the displayed pad across phone dimensions',()=>{
 const stick=new MoveGesture(()=>{});
 stick.start(1);
 for(const radius of [48,60,72]){
  assert.ok(Math.abs(stick.move(1,0,-radius/2,{},radius).forward-(.5-.12)/.88)<1e-8);
  assert.equal(stick.move(1,0,-radius,{},radius).forward,1);
 }
});

test('smoke remains at its emission point and disperses on the same clock at 30 and 120 Hz',()=>{
 const simulate=rate=>{
  const smoke=new SmokePlume(),tip=new T.Vector3();
  try{
   for(let i=0;i<=rate*2;i++)smoke.emit(i/rate,tip.set(i/rate,1,0));
   return [...smoke.geometry.attributes.origin.array];
  }finally{smoke.geometry.dispose();smoke.material.dispose();}
 };
 const low=simulate(30),high=simulate(120);
 assert.ok(low.every((v,i)=>Math.abs(v-high[i])<1e-6));
 assert.ok(new Set(low.filter((v,i)=>i%3===0&&v>0)).size>30);
});

test('smoke grows along connected strips and hides samples the tip has yet to emit',()=>{
 const smoke=new SmokePlume(),tip=new T.Vector3(.12,1.32,.28);
 try{
  assert.equal(smoke.geometry.drawRange.count,0);
  smoke.emit(0,tip);
  const first=smoke.geometry.drawRange.count;
  smoke.emit(.75,tip);
  const later=smoke.geometry.drawRange.count;
  assert.ok(first>0&&later>first&&later<smoke.geometry.index.count);
  smoke.emit(3.1,tip);
  assert.equal(smoke.geometry.drawRange.count,smoke.geometry.index.count);
  const origins=smoke.geometry.attributes.origin;
  assert.ok(tip.distanceTo(new T.Vector3().fromBufferAttribute(origins,0))<1e-6);
  smoke.reset();smoke.emit(7,tip.set(3,1.32,.28));
  assert.equal(smoke.geometry.drawRange.count,first);
 }finally{smoke.geometry.dispose();smoke.material.dispose();}
});

test('landing guard segments cover the exposed lip and leave each active stair flight open',()=>{
 const steel=new T.MeshStandardMaterial(),floor=new T.MeshStandardMaterial();
 try{
  for(const id of [0,1,2,4,5]){
   const layout=makeLayout(id,6,true),group=new T.Group(),boxes=[];
   layout.publicFloors=[0,1,2,4,5];
   addStairwell(group,{box:(...args)=>boxes.push(args)}, {floor,steel},layout);
   const rails=group.children[0].userData.landingGuards;
   for(let i=0;i<60;i++){
    const x=-34.45+i*.1;
    const flight=layout.stairLinks.some(link=>Math.abs(x-link.x)<1);
    assert.equal(rails.some(([a,b])=>x>a&&x<b),!flight);
   }
   for(const [a,b] of rails)for(const x of [a,b]){
    assert.ok(boxes.some(([m,bx,y,z])=>m===steel&&bx===x&&Math.abs(y-.49)<1e-6&&z===-17.79));
   }
  }
 }finally{floor.dispose();steel.dispose();}
});

test('a doctor witnessing aim triggers the operating team escape and the subsequent lift outcome',()=>{
 const e=hospitalSim('china');
 try{
  e.floor=3;e.npcs.length=0;e.playerPos.set(0,0,0);
  const doctor=e.spawnNPC({gender:'female'},'doctor',3,new T.Vector3(0,0,2),null,'observer');
  doctor.operationDoctor=true;doctor.visual.root.rotation.y=Math.PI;
  e.lineOfSight=()=>true;
  assert.equal(e.drawWeapon({aiming:true}),true);
  e.aiming=true;
  const escape=e.objectives.china.escape;
  escape.update();
  assert.equal(doctor.operatingFlee,true);
  assert.equal(e.checkAssignmentWeaponWitness(true),false);
  assert.equal(e.mission.result,null);
  const lift=e.hospitals[3].lift;
  doctor.pos.set(escape.goal.x,0,escape.goal.z);lift.amount=1;
  escape.update();e.mission.elapsed+=1;lift.amount=0;escape.update();
  assert.equal(e.mission.result.success,false);
  assert.match(e.mission.result.reason,/lift doors closed/);
 }finally{disposeSim(e);}
});

test('American Michael Bennett announcement uses the original recorded file',()=>{
 const text=patientPages('america')[0];
 assert.match(text,/^Michael Bennett,/);
 const lookup=country=>countryVoice(text,{gender:'female',voiceCountry:country,voiceRole:'staff',voicePlayMode:'story'});
 const original=lookup('england'),us=lookup('america');
 assert.equal(us.key,original.key);
 const bytes=readFileSync(new URL('../public/audio/'+us.key+'.mp3',import.meta.url));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'f7b128c6ca67d9d0973164943480b072825ad3bcf518356ff8e3ad9475718a83');
 assert.ok(!patientPages('england').includes(text));
});

test('visitors at other offices use separate real waiting seats on multiple floors',()=>{
 const e=hospitalSim('china');
 try{
  const op=e.objectives.china;
  for(const floor of [0,1,2])for(let i=0;i<4;i++){
   e.spawnNPC({},'patient',floor,new T.Vector3(0,0,30),null,'patient-'+floor+'-'+i);
  }
  op.patients.seatOtherPatients();
  const waiting=e.npcs.filter(n=>n.waitingDepartment);
  assert.deepEqual(new Set(waiting.map(n=>n.floor)),new Set([0,1,2]));
  assert.ok(new Set(waiting.map(n=>n.waitingDepartment)).size>=5);
  const occupied=new Set();
  for(const n of waiting){
   assert.notEqual(n.waitingDepartment,op.office.id);
   assert.ok(n.seated&&e.hospitals[n.floor].seats.some(s=>
    s.waiting&&s.department===n.waitingDepartment&&n.pos.x===s.x&&n.pos.z===s.z));
   const seat=[n.floor,n.pos.x,n.pos.z].join(',');
   assert.ok(!occupied.has(seat));occupied.add(seat);
  }
 }finally{disposeSim(e);}
});
