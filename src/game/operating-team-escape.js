import {seesDrawnWeapon} from './loadout.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export class OperatingTeamEscape{
  constructor(e){this.e=e;this.active=false;}

  panic(){
    const e=this.e;
    if(this.active||!e.mission.china||e.floor!==3||e.mission.result)return;
    this.active=true;
    this.at=e.mission.elapsed;
    for(const door of e.levels[3].doors)door.locked=false;
    const lift=e.hospitals[3].lift,stair=e.levels[3].stairDoor;
    this.goal=lift?{x:lift.x,z:lift.faceZ-1.25}:{x:stair.x,z:stair.z-.95};
    for(const n of e.npcs.filter(n=>n.operationDoctor&&!n.dead&&!n.injury?.dead)){
      e.systems.stand(n,this.goal);
      n.operatingFlee=true;n.speed=4.2;n.reporting=null;n.nextOperatingRoute=0;
      n.voiceVersion=(n.voiceVersion||0)+1;
      e.life?.speak(n,"Please don't do this. Please let me go!",true);
      e.audio.gasp?.({x:n.pos.x,y:1.5,z:n.pos.z,floor:3});
    }
  }

  prepare(n){
    if(!n.operatingFlee||n.dead)return false;
    const e=this.e;
    n.activity=null;n.reporting=null;
    if(n.exitReachedAt!=null){n.path=[];return true;}
    if(e.mission.elapsed>=(n.nextOperatingRoute||0)){
      const lift=e.hospitals[3].lift,stair=e.levels[3].stairDoor;
      if(lift&&!lift.departingDoctor){lift.open=true;lift.closeTimer=2;}
      if(!lift&&distance(n.pos,stair)<2.6&&!stair.open){
        if(Math.abs(stair.angle)<.025)stair.openAngle=-Math.PI/2;
        e.requestDoor(stair,true);
      }
      e.routeNPC(n,this.goal);
      n.nextOperatingRoute=e.mission.elapsed+.8;
    }
    return true;
  }

  update(){
    const e=this.e,m=e.mission;
    if(m.result||!m.china)return;
    if(!this.active&&e.floor===3&&e.weaponDrawn&&e.npcs.some(n=>n.operationDoctor&&!n.dead&&!n.injury?.dead&&seesDrawnWeapon(n.pos,e.playerPos,n.visual.root.rotation.y,e.lineOfSight(n.pos,e.playerPos,3),15)))this.panic();
    if(!this.active)return;
    const lift=e.hospitals[3].lift;
    if(lift&&!e.npcs.some(n=>n.operatingFlee&&!n.dead&&n.exitReachedAt!=null))delete lift.departingDoctor;
    for(const n of e.npcs.filter(n=>n.operatingFlee&&!n.dead)){
      if(n.exitReachedAt==null&&distance(n.pos,this.goal)<.45&&(!lift||lift.amount>.8)){
        n.exitReachedAt=m.elapsed;n.path=[];
      }
      if(n.exitReachedAt==null)continue;
      let escaped,reason;
      if(lift){
        lift.open=m.elapsed-n.exitReachedAt<.65;
        lift.closeTimer=0;lift.departingDoctor=true;
        escaped=!lift.open&&lift.amount<.025;
        reason='An operating doctor escaped upstairs when the lift doors closed.';
      }else{
        escaped=m.elapsed-n.exitReachedAt>1.1;
        reason='An operating doctor escaped upstairs through the stairwell.';
      }
      if(escaped){m.finish(false,reason);e.finish();return;}
    }
  }
}
