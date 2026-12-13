import {GameEngine} from '../src/game/engine.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {RoomPrivacy} from '../src/game/room-privacy.js';import {ChinaCase} from '../src/game/china-rules.js';import {Mission,defaultSave} from '../src/game/mission.js';import {securityCount} from '../src/game/security-rules.js';
test('privacy uses two five-second grace stages and leaving restarts with a request',()=>{const p=new RoomPrivacy();assert.equal(p.enter('office',0),'request');assert.equal(p.update('office',4.9),null);assert.equal(p.update('office',5),'warning');assert.equal(p.update('office',9.9),null);p.leave();assert.equal(p.enter('office',9.9),'request');assert.equal(p.update('office',15),'warning');assert.equal(p.update('office',20),'security');});
test('first wrong equipment selection retains the original order; second wrong selection exposes the disguise',()=>{const m={elapsed:0,random:()=>.5,result:null},c=new ChinaCase(m);c.entered=true;c.disguised=true;c.request();const id=c.order.id;assert.equal(c.choose('incorrect'),false);assert.equal(c.order.id,id);assert.equal(c.mistakes,1);assert.equal(c.choose(id),true);assert.equal(c.order,null);c.request();c.choose('incorrect');assert.equal(c.disguised,false);assert.notEqual(c.verificationAt,null);});
test('story security progression reaches the requested counts',()=>{for(const [level,count]of[[1,1],[2,2],[7,3],[10,4]])assert.equal(securityCount(level),count);});
test('mandatory hidden actors block only Story completion',()=>{const m=new Mission(defaultSave(),1);m.targetDown=true;m.requiredHiddenIds.add('hidden');assert.equal(m.escape(),undefined);m.eliminatedIds.add('hidden');assert.ok(m.escape().success);const f=new Mission(defaultSave(),1);f.playMode='freestyle';f.targetDown=true;f.requiredHiddenIds.add('hidden');assert.ok(f.escape().success);});

import * as T from 'three';
import {COUNTRIES,LEGACY_COUNTRIES,migrateInternational,setPlayMode,countryFor,campaignLevel,recordInternationalResult} from '../src/game/international.js';
import {prepareAssignment,countryStory} from '../src/game/assignment.js';
import {hospitalSim,advanceSim,disposeSim} from './helpers/hospital-sim.js';
import {makePlayer,disposeCharacterAssets} from '../src/game/assets.js';
import {realModel} from './helpers/real-rig.js';
import {eveningColor,EVENING_WEATHER} from '../src/game/evening-weather.js';

test('the ten-country order, old progress mapping and attempts survive migration without unlocking new countries',()=>{
 assert.deepEqual(COUNTRIES.map(c=>c.id),['france','nigeria','china','india','russia','venezuela','america','romania','uganda','england']);
 const old={internationalVersion:2,completedCountryIds:LEGACY_COUNTRIES.map(c=>c.id),countryAttempts:LEGACY_COUNTRIES.map((c,i)=>i+1),coins:880};const next=migrateInternational(old);assert.deepEqual(next.completedCountryIds,['france','nigeria','china','india','america','england']);assert.equal(campaignLevel(next),5);assert.equal(next.countryAttempts[4],0);assert.equal(next.countryAttempts[5],0);assert.equal(next.countryAttempts[6],12);
 const twice=migrateInternational(next);assert.deepEqual(twice,next);
});
test('completed destinations replay their default Story and original level without granting progress twice',()=>{
 const save=defaultSave();save.completedCountryIds=['france','nigeria','china'];save.campaignCompleted=3;assert.ok(setPlayMode(save,'story','nigeria'));assert.equal(countryFor(save).id,'nigeria');assert.equal(campaignLevel(save),2);const a=prepareAssignment(save);assert.equal(a.story.id,countryStory(COUNTRIES[1]).id);assert.equal(a.type,'standard');assert.equal(a.introSeen,false);recordInternationalResult(save,{country:COUNTRIES[1],playMode:'story'},true);assert.equal(save.campaignCompleted,3);assert.equal(countryFor(save).id,'china');assert.equal(save.pendingTravel.to,'china');
});
test('role revelations come after the situation, and disguise/rescue instructions do not reveal the office number',()=>{
 for(const country of COUNTRIES){const s=defaultSave();s.completedCountryIds=COUNTRIES.slice(0,country.index).map(c=>c.id);const a=prepareAssignment(s);assert.doesNotMatch(a.story.panels[0][1],/hired you|hired as/i);assert.match(a.story.panels.at(-1)[1],/hired you/);if(['infiltration','rescue'].includes(a.type)){assert.doesNotMatch(a.story.panels.at(-1)[1],/room \d{3}|ground.floor Records/);assert.doesNotMatch(a.story.assignmentSteps.join(' '),/room \d{3}|Records \(G\)/);}}
});
test('China rejects remote wardrobe actions and requires the cafeteria spoon before mixing',()=>{
 const e=hospitalSim();try{const o=e.objectives.china,c=o.case;c.poisoned=c.sealed=c.badge=true;e.playerPos.set(o.changePoint.x-3,0,o.changePoint.z);assert.equal(o.interactions().some(i=>i.type==='china-wardrobe'),false);assert.equal(o.interact({type:'china-wardrobe',x:e.playerPos.x,z:e.playerPos.z}),false);e.playerPos.set(o.changePoint.x-.35,0,o.changePoint.z);assert.ok(o.interact({type:'china-wardrobe'}));assert.ok(e.canStand(e.playerPos.x,e.playerPos.z,.3,o.officeFloor));for(let i=0;i<60;i++)o.update(.05);assert.ok(e.canStand(e.playerPos.x,e.playerPos.z,.3,o.officeFloor),'inward cupboard leaves must not trap the actor');}finally{disposeSim(e);}
 const f=hospitalSim();try{const o=f.objectives.china;o.doctor.pos.set(o.bathroomGoal.x,0,o.bathroomGoal.z);o.phase='bathroom';f.playerPos.set(o.cupPoint.x,0,o.cupPoint.z-.5);assert.equal(o.interact({type:'china-poison'}),false);f.floor=0;f.playerPos.set(o.spoonPoint.x+.7,0,o.spoonPoint.z);assert.ok(o.interact({type:'china-spoon'}));assert.equal(o.hasSpoon,true);f.floor=o.officeFloor;f.playerPos.set(o.cupPoint.x,0,o.cupPoint.z-.5);assert.ok(o.interact({type:'china-poison'}));}finally{disposeSim(f);}
});
test('actual rig stirring reaches the same spoon grip in every orientation without stretching bones',async()=>{
 for(const gender of ['male','female']){const assets={[gender]:await realModel(gender==='male'?'adrian':'alex'),animations:{},sources:{},clipCache:{},clothCache:new Map(),appearanceCache:new Map()},v=makePlayer(assets,gender,{gender});try{const arm=v.model.getObjectByName('RightForeArm'),hand=v.hand,lengths=[arm.position.length(),hand.position.length()];for(const yaw of[0,Math.PI/2,Math.PI,Math.PI*1.5])for(let i=0;i<24;i++){v.root.position.set(4,0,8);v.root.rotation.y=yaw;v.animate(i/30,0,.03);v.root.updateMatrixWorld(true);const target=v.root.localToWorld(new T.Vector3(-.12+Math.cos(i)*.02,1.06,.37+Math.sin(i)*.02)),pose=v.poseMixing(target);assert.ok(pose.grip.distanceTo(target)<.015,`${gender}: spoon detached by ${pose.grip.distanceTo(target)}`);assert.deepEqual([arm.position.length(),hand.position.length()],lengths);}}finally{v.dispose();disposeCharacterAssets(assets);}}
});
test('golden hour gradually reaches sunset and night, with climate-specific weather in every active destination',()=>{
 assert.deepEqual(Object.keys(EVENING_WEATHER).sort(),COUNTRIES.map(c=>c.id).sort());assert.equal(EVENING_WEATHER.russia,'snow');assert.equal(EVENING_WEATHER.uganda,'clear');assert.equal(EVENING_WEATHER.romania,'clear');for(const id of['india','venezuela','romania']){const start=eveningColor(id,0),middle=eveningColor(id,60),night=eveningColor(id,150);assert.ok(start.r>start.b&&middle.r>middle.b);assert.ok(night.r+night.g+night.b<.1);const before=eveningColor(id,59.99);assert.ok(Math.abs(before.r-middle.r)<.001);}
});

test('two physical patient interruptions enter individually within thirty seconds, even when mixing is stopped',()=>{
 const e=hospitalSim();try{const o=e.objectives.china;e.npcs=e.npcs.filter(n=>n===o.doctor||n.officeVisitor);o.doctor.pos.set(o.bathroomGoal.x,0,o.bathroomGoal.z);o.phase='bathroom';o.returnAt=500;for(const [i,d]of o.doors.entries()){const side=Math.sign(o.office.center.z-d.z);e.spawnNPC({name:`Visitor ${i}`},'patient',o.officeFloor,e.systems.navigationFor(o.officeFloor).nearest({x:d.x,z:d.z-side*3}).point,null,`interruption-${i}`);}o.patients.reserve();o.patients.begin(0);e.playerPos.set(0,0,30);const last=new Map(o.patients.entries.map(v=>[v.n,v.n.pos.clone()]));for(let i=0;i<600;i++){advanceSim(e,.05);for(const v of o.patients.entries){assert.ok(v.n.pos.distanceTo(last.get(v.n))<.2,'visitors must walk instead of appearing at a door');last.get(v.n).copy(v.n.pos);}}assert.equal(o.patients.entries.length,2);assert.ok(o.patients.entries.every(v=>v.visited&&v.enteredAt<30),JSON.stringify(o.patients.entries.map(v=>({phase:v.phase,due:v.due,pos:v.n.pos.toArray(),goal:v.goal}))));assert.ok(o.patients.entries[1].enteredAt-o.patients.entries[0].enteredAt>3);assert.equal(e.mission.result,null);}finally{disposeSim(e);}
});
test('a discovery visitor starts entering only after the new five-second closure deadline, without a visible countdown',()=>{
 const e=hospitalSim();try{const o=e.objectives.china;e.npcs=e.npcs.filter(n=>n===o.doctor||n.officeVisitor);for(const [i,d]of o.doors.entries()){const side=Math.sign(o.office.center.z-d.z);e.spawnNPC({name:`Visitor ${i}`},'patient',o.officeFloor,e.systems.navigationFor(o.officeFloor).nearest({x:d.x,z:d.z-side*3}).point,null,`discovery-${i}`);}o.patients.reserve();o.phase='drinking';o.case.coffeePrepared=true;o.drinkUntil=0;advanceSim(e,5.1);assert.equal(e.mission.result,null);assert.ok(o.patients.entries.some(v=>v.phase==='discovering'||v.nextPhase==='discovering'),'discovery begins on deadline failure without teleporting a patient');assert.equal(Object.hasOwn(o.hud(),'discoverySeconds'),false);}finally{disposeSim(e);}
});

test('every active target-country rota physically departs and returns in Story and Freeplay',()=>{
 for(const id of['france','nigeria','america','england'])for(const mode of['story','freestyle']){const e=hospitalSim(id);try{e.mission.playMode=mode;const o=e.covert,n=o.custodian;e.npcs=[n];e.playerPos.set(0,0,30);o.breakAt=0;advanceSim(e,90,()=>o.backAt!=null);assert.ok(o.backAt!=null,`${id}/${mode} did not reach break destination: ${n.pos.toArray()}`);assert.equal(o.insideOffice(n),false);advanceSim(e,120,()=>o.phase==='working');assert.equal(o.phase,'working',`${id}/${mode} did not return: ${n.pos.toArray()}`);assert.equal(o.insideOffice(n),true);}finally{disposeSim(e);}}
});
test('only tactical security/hidden searches extend outages and guidance never suppresses results',()=>{
 const e=hospitalSim('nigeria');try{e.say=()=>{};e.triggerBlackout(5);assert.equal(e.blackout,5);e.mission.state='escape';const guard=e.spawnNPC({name:'Guard'},'security',0,{x:0,z:20},null,'guard');e.triggerBlackout(5);assert.equal(e.blackout,15);guard.dead=true;e.triggerBlackout(5);assert.equal(e.blackout,5);const hidden=e.spawnNPC({name:'Offender'},'doctor',0,{x:0,z:18},null,'hidden');hidden.wasHidden=true;e.triggerBlackout(5);assert.equal(e.blackout,15);}finally{disposeSim(e);}
});

test('a graphics reset preserves the debrief and resumes the same active stair trip',()=>{
 const oldWindow=globalThis.window,oldDocument=globalThis.document,target={addEventListener(){},hidden:false};
 globalThis.window=target;globalThis.document=target;
 try{
  const e=Object.create(GameEngine.prototype),signals=[],pauses=[];
  const mission={result:{success:false}},trip={destination:1,age:3.15};
  let failures=0,viewportUpdates=0;
  Object.assign(e,{
   renderer:{domElement:target},keys:new Set(['KeyW']),mission,stairTravel:trip,
   audio:{pause(value){pauses.push(value);}},syncViewport(){viewportUpdates++;},
   hooks:{fatal(){failures++;},graphics(value){signals.push(value);}},
  });
  e.bindEvents();
  e.handlers.webglcontextlost({preventDefault(){}});
  assert.equal(e.contextLost,true);
  assert.deepEqual(pauses,[true]);
  assert.deepEqual(signals,[]);
  mission.result=null;
  e.handlers.webglcontextlost({preventDefault(){}});
  assert.equal(e.keys.size,0);
  assert.deepEqual(signals,[true]);
  e.handlers.webglcontextrestored();
  assert.equal(e.contextLost,false);
  assert.equal(failures,0);
  assert.equal(viewportUpdates,1);
  assert.equal(e.mission,mission);
  assert.equal(e.stairTravel,trip);
  assert.deepEqual(signals,[true,false]);
  assert.deepEqual(pauses,[true,true,false]);
 }finally{globalThis.window=oldWindow;globalThis.document=oldDocument;}
});
