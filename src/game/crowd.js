const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// Route around the obstruction before rejoining the original path. The
// detour uses the original route direction instead of rotating a lateral
// vector toward the destination at every step.
export function crowdStep(engine,n,goal,step,dt){
 if(step>.12){const count=Math.ceil(step/.12);let moved=false;for(let i=0;i<count;i++)moved=crowdStep(engine,n,goal,step/count,dt/count)||moved;return moved;}
 const dx=goal.x-n.pos.x,dz=goal.z-n.pos.z,dist=Math.hypot(dx,dz);
 if(dist<.0001){n.passing=null;return false;}
 const vx=dx/dist,vz=dz/dist,now=engine.mission.elapsed;
 const moveToward=(x,z)=>{
  const dx=x-n.pos.x,dz=z-n.pos.z,length=Math.hypot(dx,dz);
  if(length<.0001)return false;
  const fraction=Math.min(1,step/length),nx=n.pos.x+dx*fraction,nz=n.pos.z+dz*fraction;
  if(!engine.npcCanMoveTo(n,nx,nz))return false;
  n.pos.x=nx;n.pos.z=nz;
  return true;
 };
 let pass=n.passing;
 if(pass&&(pass.goalX!==goal.x||pass.goalZ!==goal.z||now>pass.until||distance(pass.body,pass.origin)>.9)){
  n.passing=pass=null;
 }
 if(pass&&distance(n.pos,pass.points[pass.leg])<.045){
  if(++pass.leg===pass.points.length)n.passing=pass=null;
 }
 if(pass)return moveToward(pass.points[pass.leg].x,pass.points[pass.leg].z);
 if(moveToward(goal.x,goal.z))return true;
 const people=(engine.crowdIndex?.nearby(n.pos,n.floor)||engine.npcs).filter(o=>o!==n&&o.floor===n.floor&&!o.hiddenDormant&&!o.dead&&!o.evacuated&&!o.lying&&!o.baby).map(o=>o.pos);
 if(n.floor===engine.floor)people.push(engine.playerPos);
 let blocker,nearest=Infinity;
 for(const p of people){
  const x=p.x-n.pos.x,z=p.z-n.pos.z,ahead=x*vx+z*vz,gap=Math.hypot(x,z);
  if(ahead>=-.06&&ahead<1.15&&Math.abs(x*vz-z*vx)<.62&&gap<nearest){blocker=p;nearest=gap;}
 }
 if(!blocker)return false;
 for(const side of [1,-1]){
  const x=-vz*.73*side,z=vx*.73*side;
  const shoulder={x:n.pos.x+x,z:n.pos.z+z};
  const clear={x:blocker.x+x+vx*.69,z:blocker.z+z+vz*.69};
  if(!engine.canStand(clear.x,clear.z,.22,n.floor,null,n)||!moveToward(shoulder.x,shoulder.z))continue;
  n.passing={side,body:blocker,origin:{x:blocker.x,z:blocker.z},goalX:goal.x,goalZ:goal.z,points:[shoulder,clear],leg:0,until:now+2.8};
  return true;
 }
 return false;
}

export function staffAvoidsPlayer(n){
 return ['doctor','nurse','staff','security'].includes(n.role)&&!n.operationDoctor&&!n.rescueSurrendered&&!n.accompliceHeld&&!n.lying&&!n.dead;
}

export function stepAsideForPlayer(engine,n,dt,hurry){
 if((!staffAvoidsPlayer(n)&&!hurry)||n.floor!==engine.floor||n.dead||n.lying||n.evacuating||n.reporting)return false;
 const player=engine.playerPos,now=engine.mission.elapsed;
 let aside=n.playerSidestep;
 if(aside&&(distance(n.pos,aside)<.06||now>aside.until)){n.playerSidestep=null;return false;}
 if(!aside){
  if(!hurry&&((n.playerBumpUntil||0)<=now||distance(n.pos,player)>.67))return false;
  const dx=n.pos.x-player.x,dz=n.pos.z-player.z,gap=Math.hypot(dx,dz);
  if(gap<.001)return false;
  const x=dx/gap,z=dz/gap;
  for(const turn of [1.1,-1.1,.65,-.65,0]){
   const goal={x:n.pos.x+(x*Math.cos(turn)-z*Math.sin(turn))*.74,z:n.pos.z+(z*Math.cos(turn)+x*Math.sin(turn))*.74};
   if(engine.canStand(goal.x,goal.z,.22,n.floor,null,n)){aside=n.playerSidestep={...goal,until:now+1.1};break;}
  }
 }
 if(!aside)return false;
 const moved=crowdStep(engine,n,aside,(hurry?3.6:1.45)*dt,dt);
 if(moved)n.playerBumpUntil=0;
 return moved;
}

// A doorway is a narrow shared resource. A short lease lets one body clear
// the threshold before the next enters; queued bodies use their idle pose.
export function queueAtDoor(engine,n,door){
 const now=engine.mission.elapsed,range=distance(n.pos,door);let lease=door.traffic;
 if(lease&&((engine.npcs&&!engine.npcs.includes(lease.owner))||lease.owner.dead||lease.owner.evacuated||lease.owner.floor!==n.floor||!lease.owner.path?.length||now>lease.until||distance(lease.owner.pos,door)>3.4))door.traffic=lease=null;
 if(range>2.7)return false;
 if(!lease){door.traffic=lease={owner:n,until:now+4,progress:{x:n.pos.x,z:n.pos.z}};}
 if(lease.owner===n){if(distance(n.pos,lease.progress)>.15){lease.until=now+3;lease.progress={x:n.pos.x,z:n.pos.z};}return false;}
 return range<2.15;
}

export function evacuationStep(engine,n,goal,step,dt){
 if(step>.12){const count=Math.ceil(step/.12);let moved=false;for(let i=0;i<count;i++)moved=evacuationStep(engine,n,goal,step/count,dt/count)||moved;return moved;}

 const dx=goal.x-n.pos.x,dz=goal.z-n.pos.z,length=Math.hypot(dx,dz);if(length<.001)return false;
 const vx=dx/length,vz=dz/length,move=(x,z)=>{if(!engine.npcCanMoveTo(n,x,z))return false;n.pos.x=x;n.pos.z=z;return true;};
 if(move(n.pos.x+vx*step,n.pos.z+vz*step)){n.queueTime=0;return true;}
 n.queueTime=(n.queueTime||0)+dt;
 const blocker=(engine.crowdIndex?.nearby(n.pos,n.floor)||engine.npcs).filter(o=>o!==n&&o.floor===n.floor&&!o.dead&&!o.evacuated&&!o.lying&&!o.baby&&distance(o.pos,n.pos)<.85).sort((a,b)=>distance(a.pos,n.pos)-distance(b.pos,n.pos))[0];
 // A person directly ahead keeps their place. Overtaking a same-direction
 // queue caused the previous crowd to fan out and block the entire corridor.
 if(blocker){const ahead=(blocker.pos.x-n.pos.x)*vx+(blocker.pos.z-n.pos.z)*vz;if(ahead>.17&&n.queueTime<1.5)return false;if(ahead<.17&&n.id.localeCompare(blocker.id)>0&&n.queueTime<2)return false;}
 const turns=[.55,-.55,1.05,-1.05];
 for(const angle of turns){const x=(vx*Math.cos(angle)-vz*Math.sin(angle))*step,z=(vz*Math.cos(angle)+vx*Math.sin(angle))*step;if(move(n.pos.x+x,n.pos.z+z))return true;}
 return false;
}
