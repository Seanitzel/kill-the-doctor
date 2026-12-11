import * as T from 'three';
import {SmokePlume} from './smoke-plume.js';
import {smokingExhale} from './smoking-pose.js';
import {disposeObjectResources} from './resources.js';
// One reusable prop set and a fixed particle pool, retired with the player.
export class WaitBreak {
 constructor(visual){
  this.visual=visual;this.root=new T.Group();this.root.name='Phone and optional smoke break';visual.root.add(this.root);this.root.visible=false;
  this.phone=new T.Group();this.phone.name='Character phone';this.root.add(this.phone);
  const black=new T.MeshStandardMaterial({color:'#10171c',roughness:.35,metalness:.5}),screen=new T.MeshBasicMaterial({color:'#92c8df'});
  this.phone.add(new T.Mesh(new T.BoxGeometry(.075,.145,.013),black));const glass=new T.Mesh(new T.PlaneGeometry(.064,.122),screen);glass.position.z=.0075;this.phone.add(glass);
  this.cigarette=new T.Group();this.cigarette.name='Optional cigarette';this.root.add(this.cigarette);
  const paper=new T.Mesh(new T.CylinderGeometry(.004,.004,.075,6),new T.MeshStandardMaterial({color:'#e3dfd1'}));paper.rotation.x=Math.PI/2;this.cigarette.add(paper);
  const ember=this.ember=new T.Mesh(new T.SphereGeometry(.0045,6,4),new T.MeshBasicMaterial({color:'#e99c54'}));ember.position.z=.038;this.cigarette.add(ember);
  this.smoke=new SmokePlume();this.breath=new SmokePlume({breath:true});
  this.smokeRoot=new T.Group();this.smokeRoot.name='World-space cigarette smoke';
  this.smokeRoot.add(this.smoke,this.breath);(visual.root.parent||this.root).add(this.smokeRoot);this.grip=new T.Vector3();this.smokeDirection=new T.Vector3();this.forward=new T.Vector3(0,0,1);this.rootRotation=new T.Quaternion();this.disposed=false;
 }
 update(active,smoking,time){
  if(this.disposed)return;this.root.visible=active;
  if(!active){this.smoke.emit(time,null);this.breath.emit(time,null);this.smoking=false;return;}if(smoking&&!this.smoking)this.smokeStarted=time;this.smoking=smoking;
  const pose=smoking?this.visual.poseSmoking?.(time-this.smokeStarted):null;if(!smoking||!pose)this.visual.poseActivity?.(smoking?'smoke-break':'phone',smoking?time-this.smokeStarted:time);this.visual.root.updateMatrixWorld(true);
  const bone=this.visual.hand;if(bone){bone.getWorldPosition(this.grip);this.visual.root.worldToLocal(this.grip);}else this.grip.set(.25,1.24,.3);
  this.phone.position.copy(this.grip);this.phone.position.y+=.035;this.phone.position.z+=.025;this.phone.rotation.set(-.7,Math.PI,0);this.phone.visible=!smoking;
  this.cigarette.visible=smoking;
  if(pose){this.grip.copy(pose.grip);this.visual.root.worldToLocal(this.grip);const direction=this.smokeDirection.copy(pose.direction).applyQuaternion(this.visual.root.getWorldQuaternion(this.rootRotation).invert());this.cigarette.quaternion.setFromUnitVectors(this.forward,direction);this.cigarette.position.copy(this.grip).addScaledVector(direction,.015);}
  else{this.cigarette.position.copy(this.grip);this.cigarette.position.z+=.035;}
  this.smoke.emit(time,smoking?this.ember.getWorldPosition(this.grip):null);
  const exhale=pose?smokingExhale(time-this.smokeStarted):0;
  this.breath.emit(time,exhale>0?pose.mouth:null,exhale,pose?.exhaleDirection);
 }
 clearSmoke(){this.smoke.reset();this.breath.reset();}
 dispose(){if(this.disposed)return;this.disposed=true;this.smokeRoot.removeFromParent();disposeObjectResources(this.smokeRoot);this.smokeRoot.clear();disposeObjectResources(this.root,{textures:true});this.root.removeFromParent();this.root.clear();}
}
