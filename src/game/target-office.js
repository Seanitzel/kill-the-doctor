import {privacyRoomAt} from './room-privacy.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inviteLine='Please come in.';
const greetLine='Oh! Excuse me. Can I help you?';
const concernLine='What are you doing?';
const leaveLine='You need to leave now, or I will call security.';

// An invited consultation is separate from trespassing during an appointment.
export class TargetOfficeInteraction {
  constructor(engine){this.e=engine;this.visit=null;}
  invite(doctor,room,walkToDesk=false){
    const e=this.e;
    if(e.mission.type!=='standard'||doctor.id!=='target'||doctor.targetFlee||!room)return;
    this.cancel();
    let desk=null;
    if(walkToDesk){
      const work=e.hospitals[doctor.floor].workstations.find(w=>w.room===room.id);
      if(work)desk=e.systems.navigationFor(doctor.floor).nearest(work.stand).point;
    }
    this.visit={doctor,room,desk,phase:'invited',until:e.mission.elapsed+45};
    doctor.officeYield=null;
    doctor.officeExitUntil=0;
    if(desk){
      doctor.activity=null;
      doctor.reaction=0;
      if(!e.routeNPC(doctor,desk))this.visit.desk=null;
    }
  }
  manages(room,floor){
    const visit=this.visit;
    return !!visit&&visit.room.id===room?.id&&visit.doctor.floor===floor&&!visit.doctor.targetFlee;
  }
  engaged(doctor){
    return this.visit?.doctor===doctor&&this.visit.phase!=='invited';
  }
  cancel(){
    const n=this.visit?.doctor;
    if(n?.activity==='office-listen'||n?.activity==='office-fold')n.activity='rest';
    this.visit=null;
  }
  prepare(n){
    const v=this.visit;
    if(!v||v.doctor!==n||n.targetFlee||n.dead)return false;
    if(v.desk){
      if(distance(n.pos,v.desk)>.45){
        if(n.cursor>=n.path.length&&n.wait<=0&&!this.e.routeNPC(n,v.desk))v.desk=null;
        if(v.desk){n.activity=null;return true;}
      }else{
        v.desk=null;n.path=[];n.activity='rest';
      }
    }
    if(!this.engaged(n))return false;
    n.path=[];
    n.reaction=0;
    n.activity=v.phase==='concern'?'office-fold':'office-listen';
    return true;
  }
  update(dt){
    const v=this.visit;
    if(!v)return;
    const e=this.e,m=e.mission,n=v.doctor,now=m.elapsed;
    if(n.dead||n.targetFlee||m.result||m.targetDown||m.state==='escape'){this.cancel();return;}
    const layout=e.levels[n.floor];
    const inside=e.floor===n.floor&&privacyRoomAt(layout,e.playerPos)?.id===v.room.id;
    if(v.phase==='invited'){
      if(now>v.until){this.cancel();return;}
      if(v.desk||n.activity==='drink'||n.clinicalPatient||privacyRoomAt(layout,n.pos)?.id!==v.room.id)return;
      if(e.floor!==n.floor||distance(n.pos,e.playerPos)>9)return;
      if(!v.invitedAt){v.invitedAt=now||Number.EPSILON;e.life?.speak(n,inviteLine,true);}
      if(!inside||distance(n.pos,e.playerPos)>3.2||now-v.invitedAt<.9||!e.lineOfSight(n.pos,e.playerPos,n.floor))return;
      this.advance(v,'greet',now+7,greetLine);
    }else if(!inside){
      this.cancel();
      return;
    }
    if(v.phase==='invited')return;
    const yaw=Math.atan2(e.playerPos.x-n.pos.x,e.playerPos.z-n.pos.z),rotation=n.visual.root.rotation;
    rotation.y+=Math.atan2(Math.sin(yaw-rotation.y),Math.cos(yaw-rotation.y))*Math.min(1,dt*9);
    if(now<v.until)return;
    if(v.phase==='greet')this.advance(v,'concern',now+5,concernLine);
    else if(v.phase==='concern')this.advance(v,'leave',now+10,leaveLine);
    else{
      this.cancel();
      m.finish(false,'The doctor called security after you refused to leave the office.');
      e.finish();
    }
  }
  advance(v,phase,until,line){
    v.phase=phase;
    v.until=until;
    v.doctor.activity=phase==='concern'?'office-fold':'office-listen';
    this.e.life?.speak(v.doctor,line,true);
  }
}
