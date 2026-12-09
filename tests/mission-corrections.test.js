import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {hospitalSim,disposeSim} from './helpers/hospital-sim.js';
import {assignmentJournal} from '../src/game/assignment-journal.js';
import {TargetAppointment} from '../src/game/appointments.js';
import {HospitalLife} from '../src/game/atmosphere.js';
import {countryVoice} from '../src/game/country-voices.js';
import pidgin from '../src/game/nigeria-dialogue.json' with {type:'json'};
import recordings from '../src/game/nigeria-voice-manifest.json' with {type:'json'};
import {PATIENT_PAGE_LINES} from '../src/game/dialogue-v25.js';
import {patientPages} from '../src/game/hospital-announcements.js';

test('entering the French target room starts the visible appointment without a rota or notice',()=>{
 const e=hospitalSim('france');
 try{
   const doctor=e.npcs.find(n=>n.id==='target'),room=doctor.room;
   const life=Object.create(HospitalLife.prototype);
   Object.assign(life,{engine:e,targetCase:{doctor,room,appointment:new TargetAppointment(()=>0)},privacy:{rooms:new Map(),active:null}});
   e.floor=room.floor;e.mission.elapsed=21;
   life.updateAppointment(room);
   assert.equal(e.mission.recordsNotice,false);
   assert.equal(e.covert.documentTaken,false);
   assert.equal(life.appointmentHUD().seconds,45);
   e.mission.elapsed=26;
   life.updateAppointment(room);
   assert.equal(life.appointmentHUD().seconds,40);
 }finally{disposeSim(e);}
});

test('the Nigeria cupboard hint is displayed before recording a single journal entry',()=>{
 const e=hospitalSim('nigeria');
 try{
   const c=e.covert;
   e.mission.recordsNotice=true;
   e.floor=c.officeFloor;
   e.playerPos.set(c.desk.x,0,c.desk.z);
   c.custodian.pos.set(0,0,30);
   c.seen=()=>false;
   let shown=0;
   e.notify=text=>{
     assert.match(text,/Maintenance on the ground floor/);
     if(!shown)assert.equal(e.mission.clues.length,0);
     shown++;
   };
   assert.equal(c.interact({type:'covert-rota-cupboard'}),true);
   assert.equal(c.interact({type:'covert-rota-cupboard'}),true);
   assert.equal(shown,2);
   assert.equal(e.mission.clues.length,1);
   assert.equal(e.mission.clues[0].source,'Patient Ward Room 205');
 }finally{disposeSim(e);}
});

test('the China journal has separate deadline and spoon entries and blocks a late poisoning',()=>{
 const e=hospitalSim('china');
 try{
   const journal=assignmentJournal(e.mission);
   assert.match(journal[0],/illegal operation in the basement 15 minutes after the mission begins/);
   assert.equal(journal[1],'Collect a spoon from the cafeteria.');
   e.mission.elapsed=900;
   assert.equal(e.mission.china.poison(false),false);
   assert.equal(e.mission.result.success,false);
 }finally{disposeSim(e);}
});

test('a witnessed draw and a later witnessed hold both fail immediately in armed Evidence and Rescue',()=>{
 for(const country of ['china','india'])for(const alreadyDrawn of [false,true]){
   const e=hospitalSim(country);
   try{
     e.floor=3;
     e.playerPos.set(0,0,0);
     e.npcs.length=0;
     const witness=e.spawnNPC({gender:'female'},'patient',3,new T.Vector3(0,0,2),null,'witness');
     witness.visual.root.rotation.y=Math.PI;
     e.lineOfSight=()=>true;
     if(alreadyDrawn){
       e.weaponDrawn=true;
       e.systems.update(.016);
     }else assert.equal(e.drawWeapon(),false);
     assert.equal(e.weaponDrawn,false);
     assert.equal(e.mission.result.success,false);
     assert.match(e.mission.result.reason,/witness saw you holding a weapon/);
   }finally{disposeSim(e);}
 }
});

test('a witnessed draw aimed at an unobstructed operating doctor stays legitimate',()=>{
 for(const country of ['china','india']){
   const e=hospitalSim(country);
   try{
     e.floor=3;
     e.playerPos.set(0,0,0);
     e.hospitals[3].colliders.length=0;
     e.npcs.length=0;
     const target=e.spawnNPC({gender:'male'},'doctor',3,new T.Vector3(0,0,-3),null,'operating-doctor');
     target.operationDoctor=true;
     const witness=e.spawnNPC({gender:'female'},'patient',3,new T.Vector3(0,0,2),null,'witness');
     witness.visual.root.rotation.y=Math.PI;
     const ray=new T.Ray(new T.Vector3(0,1.6,0),new T.Vector3(0,0,-1));
     assert.equal(e.drawWeapon({aiming:true,ray}),true);
     assert.equal(e.mission.result,null);
   }finally{disposeSim(e);}
 }
});

test('all Nigerian Pidgin dialogue selects a checked Replicate clip for each doctor or patient gender',()=>{
 const text=[...Object.keys(pidgin).filter(line=>!PATIENT_PAGE_LINES.includes(line)),...patientPages('nigeria')];
 const used=new Set();
 for(const gender of ['female','male'])for(const line of text){
   const take=countryVoice(line,{gender,voiceCountry:'nigeria',voicePlayMode:'story'});
   assert.equal(take.language,'pcm-NG');
   assert.equal(take.spokenText,take.caption);
   assert.match(take.key,new RegExp(`^countries/nigeria-pidgin/${gender}/`));
   const key=take.key.replace('countries/nigeria-pidgin/',''),record=recordings[key];
   if(used.has(key))continue;
   const audio=readFileSync(new URL(`../public/audio/${take.key}.mp3`,import.meta.url));
   assert.equal(createHash('sha256').update(audio).digest('hex'),record.sha256);
   assert.equal(record.gender,gender);
   assert.match(record.predictionId,/^[a-z0-9]+$/);
   used.add(key);
 }
 assert.equal(used.size,Object.keys(recordings).length);
});
