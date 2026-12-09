import {SeatMotion} from './seat-motion.js';
import {OFFICE_VISITOR_LINES} from './dialogue-v25.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// Existing waiting seats and existing patients belong to the hospital. This
// controller only reserves them for one visit and never creates extra chairs.
export class OfficeVisitors{
 constructor(office){this.office=office;this.e=office.e;this.entries=[];this.started=null;this.discoveryAt=null;this.reserve();this.seatOtherPatients();}
 reserve(){if(this.entries.length)return;const o=this.office,e=this.e,nav=e.systems.navigationFor(o.officeFloor),reserved=new Set(),used=new Set(),door=o.doors[0];
  for(let index=0;index<2;index++){
   const side=Math.sign(o.office.center.z-door.z),goal=nav.nearest({x:door.x,z:door.z+side*1.1}).point;
   const seat=e.hospitals[o.officeFloor].seats.filter(s=>!s.room&&!reserved.has(s)).sort((a,b)=>(a.department===o.office.id?0:1)-(b.department===o.office.id?0:1)||distance(a,door)-distance(b,door)).find(s=>{if(e.npcs.some(n=>n.floor===o.officeFloor&&n.seated&&distance(n.pos,s)<.65))return false;const front={x:s.x+Math.sin(s.rotation)*.95,z:s.z+Math.cos(s.rotation)*.95};return e.canStand(front.x,front.z,.3,o.officeFloor)&&nav.route(front,goal).length;});
   if(seat)reserved.add(seat);
   const waiting=nav.nearest(seat?{x:seat.x+Math.sin(seat.rotation)*.95,z:seat.z+Math.cos(seat.rotation)*.95}:{x:door.x+2.5,z:door.z-side*2.7}).point;
   const eligible=n=>n.role==='patient'&&n.floor===o.officeFloor&&!n.dead&&!n.seated&&!n.lying&&!n.baby&&!n.blind&&!n.recruit&&!n.rescuePatient&&!n.appointmentDeparture&&!used.has(n);
   let n=e.npcs.filter(eligible).sort((a,b)=>Number(a.person?.gender!==(index?'male':'female'))-Number(b.person?.gender!==(index?'male':'female'))||distance(a.pos,seat||waiting)-distance(b.pos,seat||waiting))[0];
   if(!n)n=e.spawnNPC({name:index?'Rowan Chen':'Maya Carter',gender:index?'male':'female',skin:index?'#c49776':'#92664d',hair:'#272323',accent:'#748c98'},'patient',o.officeFloor,waiting,null,`office-waiting-${index}`,{fixed:true});used.add(n);
   const saved={speed:n.speed,activity:n.activity,seated:n.seated,baselineY:n.baselineY,fixed:n.fixed};e.systems.stand(n,waiting);n.officeVisitor=true;n.speed=2.1;n.activity=null;e.routeNPC(n,waiting);
   this.entries.push({n,door,index,goal,waiting,seat:seat?{...seat,yOffset:-.35}:null,saved,phase:'staging'});
  }
 }
 seatOtherPatients(){
  const e=this.e;
  for(const [floor,hospital] of e.hospitals.entries()){
   if(floor===3)continue;
   const patients=e.npcs.filter(n=>n.floor===floor&&n.id.startsWith('patient-'+floor+'-')&&
    !n.officeVisitor&&!n.seated&&!n.lying&&!n.recruit&&!n.rescuePatient&&!n.appointmentDeparture&&!n.activity);
   const occupied=seat=>this.entries.some(v=>v.n.floor===floor&&v.seat&&distance(seat,v.seat)<.65)||
    e.npcs.some(n=>n.floor===floor&&distance(n.pos,seat)<.65);
   const groups=new Map();
   for(const seat of hospital.seats){
    if(!seat.waiting||!seat.department||seat.department===this.office.office.id||occupied(seat))continue;
    if(!groups.has(seat.department))groups.set(seat.department,[]);
    groups.get(seat.department).push(seat);
   }
   const offices=[...groups.values()];
   if(!offices.length)continue;
   const offset=((e.mission.seed>>>0)+floor)%offices.length;
   for(let i=0;i<Math.min(2,offices.length);i++){
    const seats=offices[(offset+i)%offices.length],count=i===0&&floor%2===0?2:1;
    for(const seat of seats.slice(0,count)){
     const n=patients.shift();
     if(!n)break;
     n.path=[];n.cursor=0;n.activity='rest';n.seated=true;n.baselineY=-.35;
     n.pos.set(seat.x,n.baselineY,seat.z);n.visual.root.rotation.y=seat.rotation;
     n.waitingDepartment=seat.department;
    }
   }
  }
 }
 begin(now){if(this.started!==null)return;this.started=now;for(const v of this.entries){v.due=now+(v.index?18:12);const route=this.e.systems.navigationFor(v.n.floor).smoothRoute(v.waiting,v.goal);let last=v.waiting,length=0;for(const cell of route){const p={x:(cell.x-11)*3,z:(cell.z-11)*3};length+=distance(last,p);last=p;}v.leaveAt=v.due-length/v.n.speed-1.8;}}
 beginWalk(v,phase,goal){v.phase=phase;v.n.activity=null;v.n.path=[];this.e.routeNPC(v.n,goal);}
 canEnter(n){return !this.office.case.poisoned||n.role!=='patient'||this.office.seal.collapsedAt!==null&&this.e.mission.elapsed>=Math.max(this.office.seal.collapsedAt+5,this.entryNotBefore??0,(this.office.doctor.bodyFall?.settledAt??this.office.seal.collapsedAt)+5)&&this.discoveryAt!==null&&!!this.office.seal.failed&&this.entries.some(v=>v.n===n&&v.phase==='discovering');}
 canUseDoor(n,door){return n.floor!==this.office.officeFloor||!this.office.doors.includes(door)||this.canEnter(n)||door.open&&this.office.roomOf(n.pos)===this.office.office.id;}
 // Standing up and route look-ahead are not door interactions. Walk within
 // arm's reach first; already-open doors still use the normal traffic queue.
 canReachDoor(n,door){if(n.role!=='patient'||n.floor!==this.office.officeFloor||!this.office.doors.includes(door))return true;const v=this.entries.find(v=>v.n===n);return !n.seated&&!v?.motion&&distance(n.pos,door)<=1.35;}
 canMoveTo(n,x,z){return n.floor!==this.office.officeFloor||this.office.roomOf({x,z})!==this.office.office.id||this.office.roomOf(n.pos)===this.office.office.id||this.canEnter(n);}
 beforeOpen(n,door){if(!this.canUseDoor(n,door)||!door.open&&!this.canReachDoor(n,door))return false;const v=this.entries.find(v=>v.n===n);if(!v||door!==v.door)return;
  if(v.phase==='discovering'&&this.office.seal.failed){door.locked=false;door.manualClosed=false;}
  if(v.phase==='entering'&&v.openedAt==null&&!door.locked&&!(door.manualClosed&&this.e.floor===n.floor&&distance(this.e.playerPos,door)<2.45)){v.openedAt=this.e.mission.elapsed;if(this.office.poisonAction)this.e.notify('A visiting patient is opening the door — stop mixing before they enter!','danger');}
 }
 observing(){return this.entries.find(v=>!v.n.dead&&!v.n.evacuated&&['entering','waiting','restaging'].includes(v.phase)&&this.office.roomOf(v.n.pos)===this.office.office.id)?.n||null;}
 prepare(n){const v=this.entries.find(v=>v.n===n);if(!v)return false;const e=this.e,o=this.office,now=e.mission.elapsed;if(n.dead||n.evacuating||n.reporting)return false;
  if(['staging','restaging'].includes(v.phase)&&distance(n.pos,v.waiting)<.4){v.standing={x:n.pos.x,z:n.pos.z};v.motionAt=now;n.activity='rest';n.path=[];if(v.seat){v.phase='sitting';v.motion=new SeatMotion(v.standing,v.seat);}else v.phase='ready';}
  if(v.phase==='ready'&&this.started!==null&&!o.case.poisoned&&!v.visited&&now>=v.leaveAt&&(v.index===0||this.entries[0].visited&&this.entries[0].phase==='ready')){v.nextPhase='entering';if(v.seat){v.phase='standing';v.motionAt=now;v.motion=new SeatMotion(v.standing||v.waiting,v.seat);v.motion.amount=1;v.motion.stand();n.seated=false;}else this.beginWalk(v,'entering',v.goal);}
  if(v.phase==='discovering'&&this.checkDiscovery())return true;
  if(v.phase==='entering'&&distance(n.pos,v.goal)<.45){n.activity='rest';n.path=[];
   v.phase='waiting';v.enteredAt=now;v.until=now+.8;n.visual.root.rotation.y=Math.atan2(e.playerPos.x-n.pos.x,e.playerPos.z-n.pos.z);e.life?.speak(n,OFFICE_VISITOR_LINES[v.index%OFFICE_VISITOR_LINES.length],true);
  }
  if(v.phase==='waiting'&&now>=v.until){v.visited=true;this.beginWalk(v,'restaging',v.waiting);}
  if(['staging','restaging','entering','discovering'].includes(v.phase)){n.activity=null;if(n.cursor>=n.path.length&&now>=(v.retry||0)){e.routeNPC(n,['entering','discovering'].includes(v.phase)?v.goal:v.waiting);v.retry=now+1;}}
  if(v.motion){const motion=v.motion,p=motion.update(Math.max(0,Math.min(.1,now-(v.motionAt??now))));v.motionAt=now;n.pos.set(p.x,p.y,p.z);n.baselineY=p.y;n.visual.root.rotation.y=v.seat.rotation;n.seatPose=p;if(motion.done){v.motion=null;if(motion.target){v.phase='ready';n.seated=true;}else{n.seated=false;n.seatPose=null;this.beginWalk(v,v.nextPhase,['entering','discovering'].includes(v.nextPhase)?v.goal:v.waiting);}}}
  return true;
 }
 collapse(now){this.entryNotBefore=now+5;this.discoveryAt=null;for(const v of this.entries){v.openedAt=null;v.visited=true;if(v.phase==='ready')continue;if(v.phase==='sitting'){continue;}if(v.motion&&v.motion.target===0){v.nextPhase='restaging';continue;}v.motion=null;this.beginWalk(v,'restaging',v.waiting);} }
 discover(){if(this.discoveryAt!==null||!this.office.seal.failed)return;this.discoveryAt=this.e.mission.elapsed;const v=this.entries.filter(v=>!v.n.dead&&!v.n.evacuated).sort((a,b)=>distance(a.n.pos,a.goal)-distance(b.n.pos,b.goal))[0];if(!v)return;
  if(v.n.seated||v.motion?.target===1){v.phase='standing';v.nextPhase='discovering';v.motionAt=this.e.mission.elapsed;v.motion=new SeatMotion(v.standing||v.waiting,v.seat);v.motion.amount=1;v.motion.stand();v.n.seated=false;}
  else{v.motion=null;this.beginWalk(v,'discovering',v.goal);}
 }
 checkDiscovery(){if(this.discoveryAt===null||!this.office.seal.failed)return false;const v=this.entries.find(v=>v.phase==='discovering'&&!v.n.dead&&!v.n.evacuated&&this.office.roomOf(v.n.pos)===this.office.office.id);if(!v)return false;v.phase='discovered';v.n.activity='rest';v.n.path=[];this.office.discoveryVisible=true;this.e.audio.gasp?.({x:v.n.pos.x,y:1.5,z:v.n.pos.z,floor:this.office.officeFloor});this.office.discoverDoctor();return true;}
 witnesses(){return this.entries.filter(v=>['entering','waiting'].includes(v.phase)&&this.office.roomOf(v.n.pos)===this.office.office.id).map(v=>v.n);}
 pose(){for(const v of this.entries)if(v.n.floor===this.e.floor&&(v.n.seated||v.n.seatPose))v.n.visual.poseSeated?.(v.n.seatPose?.weight??1,v.n.seatPose?.lean??0);}
 dispose(){for(const v of this.entries){v.n.officeVisitor=false;v.n.speed=v.saved.speed;}this.entries=[];this.office=this.e=null;}
}
