const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// A visible weapon triggers flight on this update; a target already eliminated
// before observation cannot react.
// Deadlines use mission time, so pause and menus do not burn the escape window.
export class TargetThreat{
 constructor(e){this.e=e;this.seenAt=null;this.reactAt=null;this.deadline=null;this.panicDeadline=null;}
 target(){return this.e.npcs.find(n=>n.id==='target'&&!n.dead);}
 visible(n){const e=this.e,d=distance(n.pos,e.playerPos);if(n.floor!==e.floor||d>=13)return false;if(d<.12)return true;const dx=e.playerPos.x-n.pos.x,dz=e.playerPos.z-n.pos.z,yaw=n.visual.root.rotation.y;return (dx*Math.sin(yaw)+dz*Math.cos(yaw))/d>.18&&e.lineOfSight(n.pos,e.playerPos,n.floor);}
 panic(){const n=this.target();if(n)this.react(n);}
 confirmHit(){if(this.panicDeadline!==null){this.panicDeadline=null;if(this.deadline!==null)this.deadline=this.e.mission.elapsed+15;}}
 hearShot(){const e=this.e,n=this.target();if(n&&n.floor===e.floor&&distance(n.pos,e.playerPos)<=6*(e.mission.save.upgrades.suppressor?.45:1)){this.panic();this.react(n);}}
 react(n){
  const e=this.e;
  if(this.deadline!==null)return;
  this.deadline=e.mission.elapsed+15;
  e.targetOffice?.cancel();
  Object.assign(n,{reporting:null,reaction:0,activity:null,path:[],passing:null,speed:4.4,targetFlee:true,clinicalPatient:null,officeYield:null,officeExitUntil:0});
  n.voiceVersion=(n.voiceVersion||0)+1;
  if(e.life?.queue)e.life.queue=e.life.queue.filter(line=>line.actor!==n);
  const position={x:n.pos.x,y:1.5,z:n.pos.z,floor:n.floor};
  e.audio.gasp?.(position);
  e.audio.evacuationScream?.(n.person,position);
  e.notify('The target is fleeing · stop them before they reach an exit.','danger');
  this.nextRoute=0;
 }
 prepare(n){if(!n.targetFlee||n.dead||this.e.mission.targetDown)return false;const e=this.e;n.activity=null;if(e.mission.elapsed>=(this.nextRoute||0)){const goal=n.floor?e.levels[n.floor].floorAccess:{x:0,z:39};e.routeNPC(n,goal);this.nextRoute=e.mission.elapsed+1.2;}return true;}
 update(){const e=this.e,m=e.mission,n=this.target();if(m.type!=='standard'||m.targetDown||m.result||!n)return;
  if(this.deadline!==null){const goal=n.floor?e.levels[n.floor].floorAccess:{x:0,z:39};if(distance(n.pos,goal)<1){m.finish(false,'The target escaped through the hospital exit.');e.finish();}return;}
  if(this.visible(n)&&e.weaponDrawn){this.seenAt??=m.elapsed;this.reactAt??=this.seenAt;}else if(this.reactAt!==null&&this.seenAt!==null){this.seenAt=null;this.reactAt=null;}
  if(this.reactAt!==null&&m.elapsed>=this.reactAt)this.react(n);
 }
}
