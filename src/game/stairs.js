import * as T from "three";
import {ALL_FLOORS} from "./layout.js";
import {footprint} from './collision.js';
import {mesh} from "./assets.js";
// Explicit physical landings: stairs never bypass the restricted basement gate.
export const STAIR_UP = { x: -30, z: -17.2 },
  STAIR_DOWN = { x: -33, z: -17.2 };
const flightTime=8.1, flightHeight=3.6, stairSpeed=1.6;
export function addStairwell(group, batch, m, layout) {
  if (!layout.stairDoor) return;
  const floors=layout.stairFloors||layout.publicFloors||[0,1,2],index=floors.indexOf(layout.floor),up=index<floors.length-1,down=index>0;
  layout.stairCameraBounds=[];const cameraBox=(x,y,z,w,h,d)=>layout.stairCameraBounds.push({minX:x-w/2,maxX:x+w/2,minY:y-h/2,maxY:y+h/2,minZ:z-d/2,maxZ:z+d/2});
  const base = new T.Group();
  base.name = "Public stairwell connecting public floors";
  group.add(base);
  const railHeight=.98;
  const rail=(a,b)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start);
    const bar=mesh('cylinder',m.steel,[.034,delta.length()+.05,.034],start.lerp(end,.5).toArray(),base);
    bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  };
  const post=(x,y,z)=>batch.box(m.steel,x,y+railHeight/2,z,.045,railHeight,.045);
  const flight = (offset) => {
    for (let i = 0; i < 10; i++) {
      cameraBox(-30,offset+.09+i*.18,-18-i*.4,2.05,.18,.42);cameraBox(-33,offset+1.89+i*.18,-21.6+i*.4,2.05,.18,.42);
      batch.box(
        m.steel,
        -30,
        offset + 0.09 + i * 0.18,
        -18 - i * 0.4,
        2.05,
        0.18,
        0.42,
      );
      batch.box(
        m.steel,
        -33,
        offset + 1.89 + i * 0.18,
        -21.6 + i * 0.4,
        2.05,
        0.18,
        0.42,
      );
    }
    batch.box(m.floor, -31.5, offset + 1.72, -22.2, 5.1, 0.16, 1);cameraBox(-31.5,offset+1.72,-22.2,5.1,.16,1);
    const firstZ=-17.79,lastZ=-21.81,landingZ=-22.68;
    for(const [x,upper] of [[-34,true],[-32,true],[-31,false],[-29,false]]){
      const firstY=offset+(upper?3.6:0),lastY=offset+1.8;
      rail([x,firstY+railHeight,firstZ],[x,lastY+railHeight,lastZ]);
      for(let i=0;i<=4;i++){
        const t=i/4,z=T.MathUtils.lerp(firstZ,lastZ,t);
        const tread=offset+stairSurface(upper?-33:-30,z),railY=T.MathUtils.lerp(firstY,lastY,t)+railHeight;
        batch.box(m.steel,x,(tread+railY)/2,z,.045,railY-tread,.045);
      }
      if(x===-34||x===-29){
        rail([x,lastY+railHeight,lastZ],[x,lastY+railHeight,landingZ]);
        post(x,lastY,landingZ);
      }
    }
    rail([-34,offset+1.8+railHeight,landingZ],[-29,offset+1.8+railHeight,landingZ]);
    rail([-32,offset+1.8+railHeight,lastZ],[-31,offset+1.8+railHeight,lastZ]);
    post(-31.5,offset+1.8,landingZ);
  };
  // The door landing fronts both flight mouths. At either terminal floor
  // the unused mouth is an exposed edge, as are the gaps beside the flights.
  const lip=-17.79,edges=[];
  const guard=(a,b)=>{
    edges.push([a,b]);
    for(const h of [.49,railHeight])rail([a,h,lip],[b,h,lip]);
    const bays=Math.ceil((b-a)/.95);
    for(let i=0;i<=bays;i++)post(T.MathUtils.lerp(a,b,i/bays),0,lip);
  };
  if(down||up){
    if(down)guard(-34.5,-34);
    guard(down?-32:-34.5,up?-31:-28.5);
    if(up)guard(-29,-28.5);
    base.userData.landingGuards=edges;
  }
  if (up) flight(0);
  // Ordinary floor movement stops at the stair lip. The stair links move the
  // player along both flights and their landing at the correct elevations.
  if(up||down)layout.stairBarrier=footprint(-31.5,-21.62,6,7.74,1.85,0,'stairwell');
  if (up)
    layout.stairLinks.push({
      ...STAIR_UP,
      type: "stairs",
      destination: floors[index+1],
      direction: 1,
      label: "Walk upstairs · " + ALL_FLOORS[floors[index+1]],
    });
  if (down)
    layout.stairLinks.push({
      ...STAIR_DOWN,
      type: "stairs",
      destination: floors[index-1],
      direction: -1,
      label: "Walk downstairs · " + ALL_FLOORS[floors[index-1]],
    });
}
export function inStairwell(layout,position){
  return !!layout?.stairDoor&&position.x>=-34.5&&position.x<-28.5&&position.z>=-25.5&&position.z<layout.stairDoor.z;
}

export function beginStairs(e, item) {
  if (
    e.stairTravel ||
    !inStairwell(e.levels[e.floor],e.playerPos) ||
    !e.levels[e.floor].stairLinks.some(
      (s) => s.destination === item.destination,
    ) ||
    (item.destination===3&&!e.canTravelToFloor?.(3)) ||
    Math.hypot(e.playerPos.x - item.x, e.playerPos.z - item.z) > 2.5
  )
    return false;
  const run=e.touchInput?.sprint;e.keys.clear();
  e.crouched=false;
  e.resetTouch();if(e.touchInput)e.touchInput.sprint=!!run;
  e.aiming = false;
  e.stairTravel = {
    destination: item.destination,
    direction: item.direction,
    age: 0,
    origin:e.floor,
    initialYaw: e.yaw,
    approach:Math.hypot(e.playerPos.x-item.x,e.playerPos.z-item.z)>.03?{x:item.x,z:item.z,blocked:0}:null,
  };
  e.notify(item.direction > 0 ? "Walking upstairs…" : "Walking downstairs…");
  return true;
}
export function advanceStairs(e, dt) {
  const s = e.stairTravel;
  if (!s) return false;
  if(s.approach){const a=s.approach,dx=a.x-e.playerPos.x,dz=a.z-e.playerPos.z,gap=Math.hypot(dx,dz),before=e.playerPos.clone(),step=Math.min(gap,stairSpeed*dt);e.move(dx/Math.max(gap,.001)*step,dz/Math.max(gap,.001)*step);const moved=e.playerPos.distanceTo(before);e.player.root.position.copy(e.playerPos);e.playerSpeed=moved/Math.max(dt,.001);const heading=Math.atan2(dx,dz);e.player.root.rotation.y+=Math.atan2(Math.sin(heading-e.player.root.rotation.y),Math.cos(heading-e.player.root.rotation.y))*Math.min(1,dt*8);e.player.animate?.(e.time,e.playerSpeed,dt);if(e.flashlight)e.player.poseTorch?.();e.playerGear?.update(e.mission?.save||{});if(Math.hypot(a.x-e.playerPos.x,a.z-e.playerPos.z)<.03)s.approach=null;else if(moved<.002){a.blocked+=dt;if(a.blocked>1.5){e.stairTravel=null;e.notify('Move onto the clear stairs landing, then try again.');}}else a.blocked=0;return true;}
  s.age += dt;
  if(s.age>=flightTime)return walkLanding(e,s,dt);
  const t = s.age / flightTime,
    forward = s.direction > 0 ? t : 1 - t;
  let x, z, y;
  if (forward < 0.3867) {
    const f = forward / 0.3867;
    x = -30;
    z = T.MathUtils.lerp(-17.2, -22.24, f);
    y = 1.8*T.MathUtils.clamp((-z-17.8)/4,0,1);
  } else if (forward < 0.6133) {
    const f = (forward - 0.3867) / 0.2266;
    x = T.MathUtils.lerp(-30, -33, f);
    z = -22.24;
    y = 1.8;
  } else {
    const f = (forward - 0.6133) / 0.3867;
    x = -33;
    z = T.MathUtils.lerp(-22.24, -17.2, f);
    y = flightHeight-1.8*T.MathUtils.clamp((-z-17.8)/4,0,1);
  }
  if (s.direction < 0) y -= flightHeight;
  e.playerPos.set(x, y, z);
  e.player.root.position.copy(e.playerPos);
  const heading =
    s.direction > 0
      ? forward < 0.3867
        ? Math.PI
        : forward < 0.6133
          ? -Math.PI / 2
          : 0
      : forward > 0.6133
        ? Math.PI
        : forward > 0.3867
          ? Math.PI / 2
          : 0;
  const flightYaw = T.MathUtils.lerp(Math.PI/2, -Math.PI/2, T.MathUtils.smoothstep(forward, .33, .67));
  const turn = Math.atan2(Math.sin(flightYaw-s.initialYaw), Math.cos(flightYaw-s.initialYaw));
  e.yaw = s.initialYaw + turn * T.MathUtils.smoothstep(s.age, 0, .85);
  poseStairWalk(e,dt,heading,s.direction);
  return true;
}

function poseStairWalk(e,dt,heading,direction,speed=stairSpeed){
  const rotation=e.player.root.rotation;
  rotation.y+=Math.atan2(Math.sin(heading-rotation.y),Math.cos(heading-rotation.y))*Math.min(1,dt*8);
  e.playerSpeed=speed;
  e.playerFootfalls=e.player.animate?.(e.time,speed,dt,{walkStride:1.4})?.footfalls||0;
  if(direction)e.player.poseStairs?.((x,z)=>stairSurface(x,z,direction));
  if(e.flashlight)e.player.poseTorch?.();
  e.playerGear?.update(e.mission?.save||{});
}

function walkLanding(e,trip,dt){
  const up=trip.direction>0, mouth=up?STAIR_DOWN:STAIR_UP;
  const door=e.levels[trip.destination].stairDoor;
  const doorApproach=door.z-.56;
  // Cross the level strip first, then approach the door on its centre line.
  const across=Math.abs(door.x-mouth.x),distance=across+doorApproach-mouth.z;
  const elapsed=trip.age-flightTime,duration=Math.max(.48,distance/stairSpeed);
  const progress=Math.min(1,elapsed/duration),walked=distance*progress;
  const x=across?T.MathUtils.lerp(mouth.x,door.x,Math.min(1,walked/across)):door.x;
  const z=mouth.z+Math.max(0,walked-across);
  e.playerPos.set(x,up?flightHeight:-flightHeight,z);
  e.player.root.position.copy(e.playerPos);

  const turn=across?1-T.MathUtils.smoothstep(walked,across-.48,across):0;
  const heading=Math.sign(door.x-mouth.x)*Math.PI/2*turn;
  e.yaw=(up?-Math.PI/2:Math.PI/2)*(1-T.MathUtils.smoothstep(progress,0,.9));
  poseStairWalk(e,dt,heading,0,distance/duration);
  if(progress<1)return true;

  // The next floor uses its own height origin. Rebase the camera with the
  // player so the normal orbit keeps its angle and collision clearance.
  const heightShift=up?-flightHeight:flightHeight;
  e.stairTravel=null;
  e.playerPos.set(door.x,0,doorApproach);
  e.player.root.position.copy(e.playerPos);
  if(e.camera){
    e.camera.position.y+=heightShift;
    if(e.camera.position.clone&&e.camera.quaternion?.clone){
      e.stairCameraExit={offset:e.camera.position.clone().sub(e.playerPos),orientation:e.camera.quaternion.clone(),age:0};
    }
  }
  e.setFloor(trip.destination, {stairArrival:true});
  e.notify(`${ALL_FLOORS[e.floor]} · open the stairwell door to enter`);
  e.emitHUD();
  return true;
}

export function stairSurface(x,z,direction=1){
 let height;
 if(z>=-21.81&&z<=-17.79){
  height=x>-31.5?.18*(1+Math.min(9,Math.max(0,Math.floor((-z-17.79)/.4)))):1.98+.18*Math.min(9,Math.max(0,Math.floor((z+21.81)/.4)));
 }else height=z<-21.79?1.8:x>-31.5?0:3.6;
 return height-(direction<0?3.6:0);
}

// Render the connected enclosures by themselves. Drawing complete stacked floors
// made the first visit to the shaft an expensive GPU load on mobile devices.
export function syncStairFloors(e){
  const layout=e.levels?.[e.floor],show=e.mission&&!e.mission.result&&(e.stairTravel||inStairwell(layout,e.playerPos));
  const door=layout?.stairDoor;
  // A closed, opaque stairwell door hides the hospital on the other side.
  // Keep drawing the already-visible shafts when the floor origin changes.
  const sealed=!!(show&&door&&!door.open&&Math.abs(door.angle??0)<.035&&e.scene);
  const ids=show?(layout.stairFloors||layout.publicFloors||[0,1,2]):[],ordinal=ids.indexOf(e.floor);
  const previous = e.stairViews;
  if (e.stairViewLayout === layout && e.stairViewOpen === !!show && e.stairViewSealed === sealed && previous) return;
  e.stairViewLayout = layout;
  e.stairViewOpen = !!show;
  e.stairViewSealed = sealed;
  const visible=new Map();
  e.hospitals?.forEach((hospital,id)=>{
    hospital.group.visible=id===e.floor&&!sealed;
    const shaft=hospital.stairwell;
    if(!shaft)return;
    const index=ids.indexOf(id);
    const connected=index>=0&&index!==ordinal&&!!e.scene;
    const parent=connected||sealed&&id===e.floor?e.scene:hospital.group;
    if(shaft.parent!==parent)parent.add(shaft);
    const offset=connected?(index-ordinal)*3.6:0;
    if(shaft.position.y!==offset)shaft.position.y=offset;
    if(connected||show&&id===e.floor)visible.set(id,offset);
  });
  e.stairViews=visible;
}
