import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraFraction,footprint} from '../src/game/collision.js';
import {nearbyColliders} from '../src/game/collider-grid.js';
import {adaptRenderScale} from '../src/game/render-quality.js';
import {TargetOfficeInteraction} from '../src/game/target-office.js';
import {stepAsideForPlayer} from '../src/game/crowd.js';
import {makeLayout,tileAt,key} from '../src/game/layout.js';

test('spatial queries keep moving colliders after they leave their starting cells',()=>{
  const fixed=footprint(1,0,.5,.5);
  const mover={...footprint(20,20,1,1),dynamic:true};
  const all=[fixed,mover,footprint(30,30,1,1)];
  assert.deepEqual([...nearbyColliders(all,1,0,.3)],[mover,fixed]);
  Object.assign(mover,footprint(1,0,1,1));
  assert.ok([...nearbyColliders(all,1,0,.3)].includes(mover));
  assert.ok(![...nearbyColliders(all,1,0,.3)].includes(all[2]));
});

test('orbit ignores padded contact when heading into clear space and clips a real wall crossing',()=>{
  const wall=footprint(0,0,.25,9,3.6);
  const pivot={x:.32,y:1.6,z:0};
  assert.equal(cameraFraction(pivot,{x:3,y:1.6,z:1},[wall],.24),1);
  assert.ok(cameraFraction(pivot,{x:-3,y:1.6,z:1},[wall],.24)<.1);
});

test('render scaling responds to sustained slow frames and recovers gradually',()=>{
  const state={elapsed:0,frames:0,scale:1,fastWindows:0};
  for(let n=0;n<20;n++)adaptRenderScale(state,1/24);
  assert.equal(state.scale,1);
  for(let n=0;n<100;n++)adaptRenderScale(state,1/20);
  assert.equal(state.scale,.68);
  for(let n=0;n<540;n++)adaptRenderScale(state,1/60);
  assert.ok(state.scale>.68&&state.scale<1);
});

test('a staff member yields laterally and keeps the original walking route',()=>{
  const playerPos={x:0,z:0};
  const route=[{x:13,z:11}];
  const actor={role:'doctor',floor:0,pos:{x:.55,z:0},path:route,playerBumpUntil:.35};
  const engine={floor:0,playerPos,mission:{elapsed:0},npcs:[actor],canStand:()=>true,npcCanMoveTo:(_n,x,z)=>Math.hypot(x,z)>.55};
  for(let tick=0;tick<40;tick++){
    stepAsideForPlayer(engine,actor,1/60,false);
    engine.mission.elapsed+=1/60;
  }
  assert.ok(Math.abs(actor.pos.z)>.55);
  assert.equal(actor.playerSidestep,null);
  assert.equal(actor.path,route);
});

test('the invited office sequence folds the arms after 7 seconds, warns at 12, and fails at 22 only while inside',()=>{
  for(const leave of [false,true]){
    const layout=makeLayout(0),room=layout.rooms.find(r=>r.kind==='office');
    const origin={x:room.center.x,z:room.center.z};
    const doctor={id:'target',floor:0,pos:origin,activity:'rest',visual:{root:{rotation:{y:0}}}};
    const speech=[];
    const engine={mission:{type:'standard',elapsed:1,finish(success,reason){this.result={success,reason};}},levels:[layout],floor:0,playerPos:{x:origin.x+.7,z:origin.z},lineOfSight:()=>true,
      life:{speak(_actor,line){speech.push(line);}},finish(){this.ended=true;}};
    const office=new TargetOfficeInteraction(engine);
    office.invite(doctor,room);
    const at=elapsed=>{engine.mission.elapsed=elapsed;office.update(1/60);};
    at(1);
    assert.match(speech.at(-1),/come in/i);
    assert.equal(office.visit.phase,'invited');
    at(2);
    assert.match(speech.at(-1),/help you/i);
    at(8.99);assert.equal(speech.length,2);
    at(9);assert.equal(doctor.activity,'office-fold');
    at(13.99);assert.equal(speech.length,3);
    at(14);assert.match(speech.at(-1),/leave now/i);
    at(23.99);assert.equal(engine.mission.result,undefined);
    if(leave){
      engine.playerPos={x:0,z:39};
      const cell=tileAt(engine.playerPos.x,engine.playerPos.z);
      assert.notEqual(layout.cells.get(key(cell.x,cell.z))?.room,room.id);
    }
    at(24);
    assert.equal(office.visit,null);
    assert.equal(!!engine.ended,!leave);
    if(!leave)assert.equal(engine.mission.result.success,false);
  }
});
