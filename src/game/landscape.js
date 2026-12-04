import * as T from 'three';
import {material} from './assets.js';

export function addAmericanLandscape(group,batch){
  const plantings=[
    [-24,36.7,6.5],[-16,37.5,5.4],[15,37.3,6.0],[24,36.4,7.1],
    [-34,25,5.7],[33.5,26.4,6.6],[34.2,15,5.1],[-34.5,12,6.2],
  ];
  const bark=material('#846c50',{roughness:.95}),mulch=material('#4f4736'),curb=material('#7f8278');
  const green=material('#547650',{side:T.DoubleSide,roughness:.81,vertexColors:true});
  const hedge=material('#465c39',{roughness:.95});
  const leaves=[],colors=[],indices=[],trunk=new T.Object3D(),up=new T.Vector3(0,1,0);
  const trunkMatrix=[];
  for(const [index,[x,z,height]] of plantings.entries()){
    const crown=new T.Vector3(x+.37*Math.cos(index),height,z+.30*Math.sin(index));
    const foot=new T.Vector3(x,.05,z);
    batch.box(curb,x,.035,z,2.95,.12,1.82);
    batch.box(mulch,x,.105,z,2.8,.04,1.66);
    for(const side of [-1,1])batch.sphere(hedge,x+side*.94,.31,z+side*.22,.42,.24,.31);
    batch.collider?.(x,z,.42,.42,height,0,'palm-trunk');
    for(let segment=0;segment<13;segment++){
      const a=foot.clone().lerp(crown,(segment/13)**1.26),b=foot.clone().lerp(crown,((segment+1)/13)**1.26);
      const axis=b.clone().sub(a),width=.22-.085*segment/13;
      trunk.position.copy(a).lerp(b,.5);
      trunk.quaternion.setFromUnitVectors(up,axis.clone().normalize());
      trunk.scale.set(width,axis.length()+.045,width);
      trunk.updateMatrix();
      trunkMatrix.push(trunk.matrix.clone());
    }
    for(let branch=0;branch<12;branch++){
      const angle=index*1.74+branch*Math.PI*2/12,dx=Math.cos(angle),dz=Math.sin(angle);
      const reach=(1.75+.45*Math.cos(branch*2.1))*height/6;
      const rise=branch%3===0?.94:.39,droop=branch%3===0?.58:1.05;
      const center=t=>new T.Vector3(crown.x+dx*reach*t,crown.y+rise*Math.sin(t*Math.PI)-droop*t*t,crown.z+dz*reach*t);
      const tint=new T.Color().setHSL(.23+branch%3*.015,.32,.43+(branch%5)*.037);
      for(let leaflet=0;leaflet<18;leaflet++){
        const t=leaflet/19,a=center(t),b=center(t+.087),width=.44*height/6*Math.sin(Math.PI*(t+.06))**.72;
        for(const side of [-1,1]){
          const tip=center(t+.13).add(new T.Vector3(-dz*side*width,-.18*width,dx*side*width));
          const n=leaves.length/3;
          leaves.push(...a.toArray(),...b.toArray(),...tip.toArray());
          colors.push(tint.r*.81,tint.g*.81,tint.b*.81,tint.r*.94,tint.g*.94,tint.b*.94,tint.r,tint.g,tint.b);
          indices.push(n,n+1,n+2);
        }
      }
    }
  }
  const cylinders=new T.CylinderGeometry(1,.97,1,9);
  const stems=new T.InstancedMesh(cylinders,bark,trunkMatrix.length);
  trunkMatrix.forEach((matrix,i)=>stems.setMatrixAt(i,matrix));
  stems.name='American hospital palm trunks';stems.castShadow=true;group.add(stems);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(leaves,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const canopy=new T.Mesh(geometry,green);
  canopy.name='American hospital palm fronds';group.add(canopy);
}
