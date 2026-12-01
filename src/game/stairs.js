import * as T from "three";
import {ALL_FLOORS} from "./layout.js";
import { mesh, sign } from "./assets.js";
// Explicit physical landings: stairs never bypass the restricted basement gate.
export const STAIR_UP = { x: -30, z: -17.2 },
  STAIR_DOWN = { x: -33, z: -17.2 };
export function addStairwell(group, batch, m, layout) {
  if (!layout.expanded || layout.floor===3) return;
  const floors=layout.publicFloors||[0,1,2],index=floors.indexOf(layout.floor),up=index<floors.length-1,down=index>0;
  layout.stairCameraBounds=[];const cameraBox=(x,y,z,w,h,d)=>layout.stairCameraBounds.push({minX:x-w/2,maxX:x+w/2,minY:y-h/2,maxY:y+h/2,minZ:z-d/2,maxZ:z+d/2});
  const base = new T.Group();
  base.name = "Public stairwell connecting public floors";
  group.add(base);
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
    for (const x of [-34.1, -31.9, -31.1, -28.9]) {
      for (const i of [0, 3, 6, 9]) {
        const z = x < -31.5 ? -21.6 + i * 0.4 : -18 - i * 0.4,
          y = offset + (x < -31.5 ? 1.8 : 0) + i * 0.18;
        batch.box(m.steel, x, y + 0.6, z, 0.045, 1.15, 0.045);
      }
      const rail = mesh(
        "box",
        m.steel,
        [0.055, 0.06, 4.5],
        [x, offset + (x < -31.5 ? 3.16 : 1.36), -19.8],
        base,
      );
      rail.rotation.x = x < -31.5 ? -0.423 : 0.423;
    }
  };
  if (up) flight(0);
  // The lower floor owns its upward flight; connected floor rendering supplies it.
  const label = sign(
    "STAIRS",
    `${up ? "↑ UP  " : ""}${down ? "↓ DOWN" : ""} · PUBLIC FLOORS`,
    2.4,
    0.45,
  );
  label.position.set(-29, 2.5, -16.7);
  label.rotation.y = Math.PI;
  group.add(label);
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
export function beginStairs(e, item) {
  if (
    e.stairTravel ||
    !e.levels[e.floor].expanded ||
    !e.levels[e.floor].stairLinks.some(
      (s) => s.destination === item.destination,
    ) ||
    Math.hypot(e.playerPos.x - item.x, e.playerPos.z - item.z) > 2.5
  )
    return false;
  const run=e.touchInput?.sprint;e.keys.clear();
  e.resetTouch();if(e.touchInput)e.touchInput.sprint=!!run;
  e.aiming = false;
  e.stairTravel = {
    destination: item.destination,
    direction: item.direction,
    age: 0,
    origin:e.floor,
    approach:Math.hypot(e.playerPos.x-item.x,e.playerPos.z-item.z)>.03?{x:item.x,z:item.z,blocked:0}:null,
  };
  e.notify(item.direction > 0 ? "Walking upstairs…" : "Walking downstairs…");
  return true;
}
export function advanceStairs(e, dt) {
  const s = e.stairTravel;
  if (!s) return false;
  if(s.approach){const a=s.approach,dx=a.x-e.playerPos.x,dz=a.z-e.playerPos.z,gap=Math.hypot(dx,dz),before=e.playerPos.clone(),step=Math.min(gap,1.6*dt);e.move(dx/Math.max(gap,.001)*step,dz/Math.max(gap,.001)*step);const moved=e.playerPos.distanceTo(before);e.player.root.position.copy(e.playerPos);e.playerSpeed=moved/Math.max(dt,.001);const heading=Math.atan2(dx,dz);e.player.root.rotation.y+=Math.atan2(Math.sin(heading-e.player.root.rotation.y),Math.cos(heading-e.player.root.rotation.y))*Math.min(1,dt*8);e.player.animate?.(e.time,e.playerSpeed,dt);if(e.flashlight)e.player.poseTorch?.();e.playerGear?.update(e.mission?.save||{});if(Math.hypot(a.x-e.playerPos.x,a.z-e.playerPos.z)<.03)s.approach=null;else if(moved<.002){a.blocked+=dt;if(a.blocked>1.5){e.stairTravel=null;e.notify('Move onto the clear stairs landing, then try again.');}}else a.blocked=0;return true;}
  s.age += dt;
  const t = Math.min(1, s.age / 8.1),
    forward = s.direction > 0 ? t : 1 - t;
  let x, z, y;
  if (forward < 0.3867) {
    const f = forward / 0.3867;
    x = -30;
    z = T.MathUtils.lerp(-17.2, -22, f);
    y = 1.8*T.MathUtils.clamp((-z-17.8)/4,0,1);
  } else if (forward < 0.6133) {
    const f = (forward - 0.3867) / 0.2266;
    x = T.MathUtils.lerp(-30, -33, f);
    z = -22;
    y = 1.8;
  } else {
    const f = (forward - 0.6133) / 0.3867;
    x = -33;
    z = T.MathUtils.lerp(-22, -17.2, f);
    y = 3.6-1.8*T.MathUtils.clamp((-z-17.8)/4,0,1);
  }
  if (s.direction < 0) y -= 3.6;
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
  e.player.root.rotation.y+=Math.atan2(Math.sin(heading-e.player.root.rotation.y),Math.cos(heading-e.player.root.rotation.y))*Math.min(1,dt*8);
  e.yaw=forward<.3867?Math.PI/2:forward>.6133?-Math.PI/2:T.MathUtils.lerp(Math.PI/2,-Math.PI/2,(forward-.3867)/.2266);
  e.playerSpeed = 1.6;
  e.playerFootfalls=e.player.animate?.(e.time, 1.6, dt,{walkStride:1.4})?.footfalls||0;
  e.player.poseStairs?.((px,pz)=>stairSurface(px,pz,s.direction));if(e.flashlight)e.player.poseTorch?.();e.playerGear?.update(e.mission?.save||{});
  if (t === 1) {
    const p = s.direction > 0 ? STAIR_DOWN : STAIR_UP;
    e.setFloor(s.destination);
    e.playerPos.set(p.x, 0, p.z);
    e.player.root.position.copy(e.playerPos);
    if(e.camera)e.camera.position.y-=s.direction*3.6;
    e.stairTravel = null;
    syncStairFloors(e);
    e.notify(`Floor ${e.floor} · stairs landing`);
    e.emitHUD();
  }
  return true;
}

export function stairSurface(x,z,direction=1){
 let height;
 if(z>=-21.81&&z<=-17.79){
  height=x>-31.5?.18*(1+Math.min(9,Math.max(0,Math.floor((-z-17.79)/.4)))):1.98+.18*Math.min(9,Math.max(0,Math.floor((z+21.81)/.4)));
 }else height=z<-21.79?1.8:x>-31.5?0:3.6;
 return height-(direction<0?3.6:0);
}

// All connected public floors occupy their real relative heights while the
// stairwell is in view. This applies before walking starts, so the destination
// does not suddenly materialise at the final step.
export function syncStairFloors(e){
 if(!e.hospitals||!e.levels?.[e.floor]?.expanded||e.floor===3)return;
 const ids=e.levels[e.floor].publicFloors||[0,1,2],base=ids.indexOf(e.floor),open=!!e.stairTravel||e.playerPos.x<-23&&e.playerPos.z<-10;
 e.hospitals.forEach((h,id)=>{const index=ids.indexOf(id);h.group.position.y=open&&index>=0?(index-base)*3.6:0;h.group.visible=id===e.floor||open&&index>=0;const city=h.group.getObjectByName('Russian side-window cityscape');if(city)city.visible=id===e.floor;});
}
