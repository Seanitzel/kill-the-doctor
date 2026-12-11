import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildHospital} from '../src/game/hospital.js';
import {disposeHospital} from '../src/game/hospital-disposal.js';
import {bodyPenetration,obstacleBounds,STRUCTURE_CLEARANCE} from '../src/game/collision.js';
import {GameEngine} from '../src/game/engine.js';
import {hospitalHasLift,makeLayout,publicFloorIds} from '../src/game/layout.js';
import {COUNTRIES} from '../src/game/international.js';
import {EgressNavigation} from '../src/game/egress.js';
import {OperatingTeamEscape} from '../src/game/operating-team-escape.js';
import {SmokePlume} from '../src/game/smoke-plume.js';
import {withCanvas} from './helpers/hospital-sim.js';

test('lift-free hospitals keep a route to each landing and the basement stays restricted',()=>{
  const removed=new Set(['india','nigeria','venezuela','uganda']);
  for(const country of COUNTRIES){
    const hasLift=hospitalHasLift(country);
    assert.equal(hasLift,!removed.has(country.id));
    if(hasLift)continue;
    const floors=publicFloorIds(country.index+1);
    for(const floor of [0,3]){
      const layout=makeLayout(floor,country.index,country.index>=5,true,false);
      layout.stairFloors=[3,...floors];
      const materials=['floor','ceiling','steel','light','dark','stripe','wall','glass','trim','blue','white','linen','chair','wood','monitor','red','green'];
      const m=Object.fromEntries(materials.map(key=>[key,new T.MeshBasicMaterial()]));
      const h=withCanvas(()=>buildHospital(layout,m,country));
      try{
        assert.equal(h.lift,null);
        assert.ok(!h.interactables.some(item=>item.type==='elevator'));
        assert.ok(h.interactables.some(item=>item.type==='stairs'&&item.destination===(floor===3?0:3)));
        const door=layout.stairDoor;
        const leaf=h.colliders.find(c=>c.object===door);
        const route=new EgressNavigation(layout,h.colliders);
        const destination=floor===3?layout.rooms[0].center:{x:0,z:18};
        assert.ok(route.route(layout.floorAccess,destination).length>1);
        // The leaf parks against the right side, clear of both flight mouths.
        door.angle=-Math.PI/2;
        assert.ok(obstacleBounds(leaf).minZ>-17.3);
        assert.equal(bodyPenetration(door.x,door.z-.78,STRUCTURE_CLEARANCE,leaf),0);
      } finally {
        disposeHospital(h,m);
        for(const material of Object.values(m))material.dispose();
      }
    }
  }
  const e=Object.assign(Object.create(GameEngine.prototype),{
    mission:{type:'rescue',keys:[]},floor:0,levels:[{hasLift:false},{},{},{}],
  });
  assert.equal(e.travelToFloor(1),false);
  assert.equal(e.canTravelToFloor(3),false);
  e.mission.keys.push('basement');
  assert.equal(e.canTravelToFloor(3),true);
});

test('smoke survives a moving and extinguished source, then clears both world-space effects',()=>{
  const ember=new SmokePlume(),breath=new SmokePlume({breath:true});
  try{
    const high=new T.Vector3(0,1.55,0),low=new T.Vector3(.06,.94,.03),direction=new T.Vector3(0,.08,1);
    ember.emit(0,high);
    for(let i=1;i<=20;i++)ember.emit(i/60,high);
    for(let i=21;i<=32;i++)ember.emit(i/60,low);
    assert.ok([...ember.geometry.attributes.origin.array].some((v,i)=>i%3===1&&Math.abs(v-high.y)<.0001));
    breath.emit(.58,high,1,direction);
    assert.ok(breath.geometry.attributes.drift.getZ(11)>.5);
    for(let i=36;i<201;i++){
      ember.emit(i/60,null);breath.emit(i/60,null);
    }
    assert.ok(ember.geometry.drawRange.count>0&&breath.geometry.drawRange.count>0);
    ember.emit(3.65,null);breath.emit(3.65,null);
    assert.equal(ember.geometry.drawRange.count,0);
    assert.equal(breath.geometry.drawRange.count,0);
    assert.equal(ember.visible,false);
    assert.equal(breath.visible,false);
  }finally{
    for(const plume of [ember,breath]){plume.geometry.dispose();plume.material.dispose();}
  }
});


test('an operating doctor in a lift-free hospital must reach the stairs before escaping',()=>{
  const stairDoor={x:-30,z:-15.35,angle:0,open:false};
  const doctor={operationDoctor:true,pos:new T.Vector3(-29,0,-14),path:[]};
  const mission={china:{},elapsed:10,finish(success,reason){this.result={success,reason};}};
  const engine={
    floor:3,mission,npcs:[doctor],hospitals:[null,null,null,{lift:null}],
    levels:[null,null,null,{doors:[],stairDoor}],systems:{stand(){}},audio:{},
    requestDoor(door,open){door.open=open;},
    routeNPC(n,goal){n.routeGoal=goal;},
    finish(){this.finished=true;},
  };
  const escape=new OperatingTeamEscape(engine);
  escape.panic();
  assert.equal(doctor.operatingFlee,true);
  assert.equal(escape.prepare(doctor),true);
  assert.equal(stairDoor.open,true);
  assert.equal(stairDoor.openAngle,-Math.PI/2);
  assert.equal(doctor.routeGoal,escape.goal);
  escape.update();
  assert.equal(mission.result,undefined);
  doctor.pos.set(escape.goal.x,0,escape.goal.z);
  escape.update();
  mission.elapsed+=.9;
  escape.update();
  assert.equal(mission.result,undefined);
  mission.elapsed+=.3;
  escape.update();
  assert.match(mission.result.reason,/escaped upstairs through the stairwell/);
  assert.equal(engine.finished,true);
});
