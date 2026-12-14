import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {mesh} from './assets.js';
import {assetUrl} from './asset-url.js';
import {romanianMarbleTexture} from './interior-surfaces.js';
import {tileAt,key,floorOrdinal} from './layout.js';
import {floralWallBand} from './wall-surfaces.js';
import {emitSurfaceColor} from './surface-emission.js';
export const NIGERIAN_PAINTINGS=[['artMarket','nigeria-market'],['artPottery','nigeria-pottery'],['artWeaving','nigeria-weaving'],['artBaskets','nigeria-baskets'],['artGarden','nigeria-garden'],['artLagoon','nigeria-lagoon'],['artTailor','nigeria-tailor'],['artCourtyard','nigeria-courtyard'],['artProduce','nigeria-produce'],['artTextiles','nigeria-textiles'],['artHarvest','nigeria-harvest'],['artCooking','nigeria-cooking']];
export const NIGERIAN_FAMILY_ART=[["artFamily0", "nigeria-family-courtyard"], ["artFamily1", "nigeria-family-garden"], ["artFamily2", "nigeria-family-meal"], ["artFamily3", "nigeria-family-lagoon"], ["artFamily4", "nigeria-family-school"], ["artFamily5", "nigeria-family-gardening"], ["artFamily6", "nigeria-family-stories"], ["artFamily7", "nigeria-family-market"], ["artFamily8", "nigeria-family-preparing"], ["artFamily9", "nigeria-siblings-reading"], ["artFamily10", "nigeria-family-walk"], ["artFamily11", "nigeria-garden-watering"], ["artFamily12", "nigeria-grandparents-tea"], ["artFamily13", "nigeria-tailoring-family"], ["artFamily14", "nigeria-family-harvesting"], ["artFamily15", "nigeria-family-stall"], ["artFamily16", "nigeria-family-canoe"], ["artFamily17", "nigeria-family-homecoming"], ["artFamily18", "nigeria-family-craft"], ["artFamily19", "nigeria-family-porch"]];
export const INDIAN_PAINTINGS=[["artIndia0", "india-family-courtyard"], ["artIndia1", "india-handloom"], ["artIndia2", "india-river-town"], ["artIndia3", "india-flower-stall"]];
// Median of the bare plaster along the relief image's side borders.
const FLORAL_PLASTER = '#e7ddd4';
const ART={nigeria:[...NIGERIAN_PAINTINGS,...NIGERIAN_FAMILY_ART],india:INDIAN_PAINTINGS,romania:[['floral','egypt-floral'],['floorMarble','egypt-marble']]};
async function decodeArt(blob){
 if(typeof createImageBitmap==='function')return createImageBitmap(blob,{imageOrientation:'flipY'});
 const url=URL.createObjectURL(blob),image=document.createElement('img');try{image.src=url;await image.decode();image.close=()=>image.removeAttribute('src');return image;}finally{URL.revokeObjectURL(url);}
}
// Each original painting has one owned map, shared by the floor assemblies.
export function interiorArt(materials,country,maps,floorGrout){
 let controller,disposed=false,loaded=false,pending=null;const images=new Set(),jobs=[];
 for(const [name,file]of ART[country]||[]){const floor=name==='floorMarble',map=floor?materials.floor.map:new T.Texture();map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;if(!floor){maps.push(map);materials[name]=new T.MeshStandardMaterial({color:'#ffffff',map,roughness:.85,...(name==='floral'?{emissive:'#ffffff',emissiveIntensity:.035}:{})});}jobs.push({map,file,floor});}
 if(materials.floral){
  for (const wall of [materials.wall, materials.lowerWall].filter(Boolean)) {
   wall.color.set(FLORAL_PLASTER);
   wall.emissive.copy(wall.color);
   wall.emissiveIntensity=materials.floral.emissiveIntensity;
  }
  const band=floralWallBand({axis:'x',x:0,z:0}),map=materials.floral.map.clone();map.repeat.y=band.height/2.32;map.offset.y=(band.bottom-1.24)/2.32;maps.push(map);materials.floralHeader=materials.floral.clone();materials.floralHeader.map=map;
  emitSurfaceColor(materials.floral);
  emitSurfaceColor(materials.floralHeader);
 }
 return {load(signal){
  if(disposed)return Promise.reject(Error('Interior retired'));if(loaded||!jobs.length)return Promise.resolve();if(pending)return pending;
  controller=new AbortController();const active=controller,cancel=()=>active.abort(signal?.reason),decoded=new Set();if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});const timer=setTimeout(()=>active.abort(Error('Interior artwork could not load. Please retry.')),15000);
  pending=(async()=>{try{const results=await Promise.all(jobs.map(async({map,file,floor})=>{const response=await fetch(assetUrl(`images/interiors/${file}.jpg`),{signal:active.signal});if(!response.ok&&response.status!==0)throw Error('Interior artwork could not load. Please retry.');const image=await decodeArt(await response.blob());if(disposed||active.signal.aborted){image.close();throw active.signal.reason||Error('Artwork cancelled');}decoded.add(image);return {map,image,floor};}));
   for(const {map,image,floor}of results){if(floor){map.image=romanianMarbleTexture(image,floorGrout);image.close();decoded.delete(image);}else{images.add(image);map.image=image;}map.needsUpdate=true;}loaded=true;
  }catch(error){active.abort(error);for(const image of decoded)image.close();throw error;}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);pending=null;}})();return pending;
 },dispose(){if(disposed)return;disposed=true;controller?.abort();for(const image of images)image.close();images.clear();}};
}
export function hallWallFaces(layout,{includeExterior=false}={}){
 const faces=[];for(const wall of layout.walls){if(wall.door||wall.exterior&&!includeExterior)continue;for(const side of [-1,1]){const dx=wall.axis==='z'?side*.30:0,dz=wall.axis==='x'?side*.30:0,p=tileAt(wall.x+dx,wall.z+dz);if(layout.cells.get(key(p.x,p.z))?.room==='hall')faces.push({wall,side,x:wall.x+dx*.4,z:wall.z+dz*.4,rotation:wall.axis==='x'?(side<0?Math.PI:0):(side<0?-Math.PI/2:Math.PI/2)});}}
 return faces;
}
export function nigerianGalleryPlan(layout){
 if(layout.floor===3)return[];
 const faces=hallWallFaces(layout,{includeExterior:true}).filter(f=>f.wall.exterior&&f.wall.axis==='z'),left=Math.min(...faces.map(f=>f.wall.x)),right=Math.max(...faces.map(f=>f.wall.x));
 const result=[],floor=floorOrdinal(layout.floor);
 for(const [side,x]of [left,right].entries()){
  const bays=faces.filter(f=>f.wall.x===x);
  for(const [slot,z]of [-18,-12,0,6,12].entries()){
   const face=bays.find(f=>f.wall.z===z);
   if(!face)continue;
   const familySlot=[-12,0,12].indexOf(z);
   // Expanded Freeplay repeats the gallery on extra floors. The first two
   // family paintings belong to the entrance and stay out of the rotation.
   const painting=familySlot>=0
     ?NIGERIAN_FAMILY_ART[2+(floor*6+side*3+familySlot)%(NIGERIAN_FAMILY_ART.length-2)]
     :NIGERIAN_PAINTINGS[(floor*4+side*2+Number(z===6))%NIGERIAN_PAINTINGS.length];
   const hallway=side===0?'west-end':'east-end';
   // Each solid bay carries one aligned display. Offset in wall space so
   // the picture and its artifact share a consistent gap on both corridors.
   result.push({hallway,kind:'painting',painting,face:{...face,z:z-.91}});
   result.push({hallway,kind:'artifact',artifact:['textile','trays','spoons'][(floor+side+slot)%3],face:{...face,z:z+.91}});
  }
 }
 return result;
}
function panel(group,m,face,width,height,name,art){const root=new T.Group();root.name=name;root.position.set(face.x,2.45,face.z);root.rotation.y=face.rotation;group.add(root);mesh('box',m.wood,[width+.13,height+.13,.045],[0,0,0],root);mesh('plane',art,[width,height,1],[0,0,.026],root);return root;}
function textile(group,m,face){const root=new T.Group();root.name='Nigerian woven wall tray and indigo textile';root.position.set(face.x,2.44,face.z);root.rotation.y=face.rotation;group.add(root);mesh('box',m.wood,[.73,1.0,.035],[-.22,0,0],root);mesh('box',m.artIndigo,[.64,.88,.045],[-.22,0,.025],root);
 for(let i=0;i<5;i++)for(let j=0;j<4;j++){const shape=mesh('box',m.linen,[.035,.11,.01],[-.45+j*.15,-.32+i*.16,.054],root);shape.rotation.z=(i+j)%2?Math.PI/4:-Math.PI/4;}
 // A shallow woven domestic tray, rather than a sacred ceremonial object.
 const tray=mesh('cylinder',m.wood,[.24,.035,.24],[.43,.03,.06],root);tray.rotation.x=Math.PI/2;
 for(let i=0;i<7;i++){const line=mesh('box',m.linen,[.42,.012,.008],[.43,-.15+i*.05,.083],root);line.scale.x*=Math.sqrt(Math.max(.1,1-((i-3)/4)**2));}
}
function wallArtifact(group,m,face,kind){
 if(kind==='textile'){const before=group.children.length;textile(group,m,face);return group.children[before];}
 const root=new T.Group();root.name=kind==='trays'?'Nigerian woven domestic tray arrangement':'Nigerian carved wooden serving spoons';root.position.set(face.x,2.45,face.z);root.rotation.y=face.rotation;group.add(root);
 if(kind==='trays')for(let i=0;i<3;i++){
  const x=(i-1)*.43,y=i===1?.16:-.12,r=i===1?.31:.24,tray=mesh('cylinder',m.wood,[r,.035,r],[x,y,.035],root);tray.rotation.x=Math.PI/2;
  for(let row=-3;row<=3;row++)mesh('box',m.linen,[r*1.65*Math.sqrt(1-(row/4)**2),.012,.008],[x,y+row*r/4,.06],root);
 }else for(let i=0;i<3;i++){const x=(i-1)*.32;mesh('box',m.wood,[.055,.56,.035],[x,-.12,.02],root);mesh('sphere',m.wood,[.13,.19,.035],[x,.25,.02],root);mesh('sphere',m.lowerWall,[.095,.145,.012],[x,.27,.052],root);}
 return root;
}
function vase(group,batch,m,p){const root=new T.Group();root.name=p.triage?'Gold vase with white flowers · left of triage':'Gold vase with white flowers';root.position.set(p.x,0,p.z);group.add(root);mesh('cylinder',m.gold,[.14,.10,.18],[0,.1,0],root);mesh('sphere',m.gold,[.23,.34,.23],[0,.39,0],root);mesh('cylinder',m.gold,[.12,.19,.12],[0,.7,0],root);
 for(let i=0;i<5;i++){const a=i*Math.PI*2/5,x=Math.sin(a)*.19,z=Math.cos(a)*.15,y=1.18+(i%2)*.15;const delta=new T.Vector3(x,y-.7,z),stem=mesh('cylinder',m.flowerStem,[.012,delta.length(),.012],[x*.5,(y+.7)/2,z*.5],root);stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());const flower=new T.Group();flower.position.set(x,y,z);root.add(flower);mesh('sphere',m.gold,[.04,.035,.04],[0,0,0],flower);for(let k=0;k<6;k++){const angle=k*Math.PI/3,petal=mesh('sphere',m.white,[.07,.025,.13],[Math.sin(angle)*.08,.012,Math.cos(angle)*.08],flower);petal.rotation.y=angle;petal.rotation.x=.25;}}
 batch.collider?.(p.x,p.z,.54,.54,1.45,0,'decorative-vase');batch.addObject(root);return root;
}
function vaseFits(p,layout,colliders){const cell=tileAt(p.x,p.z);if(layout.cells.get(key(cell.x,cell.z))?.room!=='hall')return false;if(layout.doors.some(d=>Math.hypot(d.x-p.x,d.z-p.z)<1.8||Math.hypot(d.x-.86-p.x,d.z-p.z)<2.1))return false;return !colliders.some(c=>(c.minY||0)<1.45&&(c.maxY??3)>0&&p.x+.29>c.minX&&p.x-.29<c.maxX&&p.z+.29>c.minZ&&p.z-.29<c.maxZ);}
export function addCountryDecor(group,batch,m,layout,profile,{colliders=[],stairwell,stairBatch}={}){
 const faces=hallWallFaces(layout);
 if(profile.country==='nigeria'){
  m.artIndigo||=new T.MeshStandardMaterial({color:'#263d62',roughness:.95});
  // Galleries occupy the two far side corridors, with a separate pair of
  // family pictures at the marked entrance walls.
  group.userData.nigerianGallery=[];
  if(layout.floor===0)for(const [i,face]of entranceFaces(layout).entries()){const painting=NIGERIAN_FAMILY_ART[i],root=panel(group,m,face,1.6,1.2,'Nigerian entrance family painting',m[painting[0]]);root.userData.artwork=painting[1];batch.addObject(root);}
  for(const item of nigerianGalleryPlan(layout)){
   const root=item.kind==='painting'?panel(group,m,item.face,1.6,1.2,'Nigerian daily-life painting',m[item.painting[0]]):wallArtifact(group,m,item.face,item.artifact);
   const info={hallway:item.hallway,kind:item.kind,artwork:item.painting?.[1]||null,artifact:item.kind==='artifact'?item.artifact:null,x:item.face.x,z:item.face.z};root.userData.gallery=info;group.userData.nigerianGallery.push(info);batch.addObject(root);
  }
 }
 if(profile.country==='india'){
  group.userData.indianArt=[];
  if(layout.floor===0)for(const [i,face]of entranceFaces(layout).entries()){
   const root=i===0?silverElephant(group,m,face):panel(group,m,face,1.6,1.2,'Indian entrance family painting',m.artIndia0);batch.addObject(root);group.userData.indianArt.push({kind:i===0?'silver-elephant':'painting',x:face.x,z:face.z});
  }
  // Framed scenes of family life and craft, on solid wall bays above handrails.
  for(const [i,face]of faces.filter(f=>!f.wall.exterior&&f.wall.axis==='z'&&Math.round(f.wall.x+f.wall.z)%4!==0).filter((_,i)=>i%8===0).slice(0,3).entries()){
   batch.addObject(panel(group,m,face,1.6,1.2,'Indian framed daily-life painting',m[INDIAN_PAINTINGS[i+1][0]]));
  }
 }
 if(profile.country==='romania'){
  const door = layout.stairDoor;
  const onLanding = wall => stairwell && wall.stairwell && wall.axis === 'x' && wall.z === door.z;
  const reliefBounds = group.userData.floralPanelBounds = [];
  function placeRelief(face, band, parent, targetBatch) {
    const plane = mesh('plane', band.window ? m.floralHeader : m.floral, [2.94,band.height,1], [face.x,band.center,face.z], parent);
    plane.name='Ivory floral relief · solid hallway wall';
    plane.rotation.y=face.rotation;
    targetBatch.addObject(plane);
    reliefBounds.push({x:face.x,z:face.z,axis:face.wall.axis,side:face.side,...band,landing:parent===stairwell});
  }

  for (const face of faces) {
    if(onLanding(face.wall))continue;
    const inStairwall=face.wall.stairwell&&stairwell;
    placeRelief(face,floralWallBand(face.wall),inStairwall?stairwell:group,inStairwall?stairBatch:batch);
  }
  // The shifted landing wall is solid, even when its grid coordinate would
  // normally receive an office window. Keep the complete relief attached to
  // the enclosure so it travels with the shaft during floor transitions.
  for (const wall of layout.walls) {
    if (!onLanding(wall) || wall.door) continue;
    const band = {bottom:1.24,top:3.56,height:2.32,center:2.4,window:false};
    for (const side of [-1,1]) {
      placeRelief({wall,side,x:wall.x,z:wall.z+side*.12,rotation:side<0?Math.PI:0},band,stairwell,stairBatch);
    }
  }
  group.userData.floralPanels=reliefBounds.length;
  m.gold||=new T.MeshStandardMaterial({color:'#d4ad4c',metalness:.62,roughness:.28,emissive:'#49300d',emissiveIntensity:.16});m.flowerStem||=new T.MeshStandardMaterial({color:'#556d47',roughness:.85});
  const candidates=[...(layout.floor===0?[{x:3.7,z:31.2,triage:true}]:[]),{x:-5.2,z:29.5},{x:7.8,z:27},{x:7.8,z:-21},{x:-5.1,z:-21},...faces.map(f=>({x:f.x+(f.wall.axis==='z'?f.side*.2:0),z:f.z+(f.wall.axis==='x'?f.side*.2:0)}))],placed=[];
  for(const p of candidates){if(placed.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<8)||!vaseFits(p,layout,colliders))continue;vase(group,batch,m,p);placed.push(p);if(placed.length===4)break;}group.userData.flowerVases=placed;
 }
}

export function entranceFaces(layout){return [-6,3].map(x=>hallWallFaces(layout).find(f=>f.wall.axis==='x'&&f.wall.x===x&&f.wall.z===19.5&&f.side===1)).filter(Boolean);}
function silverElephant(group,m,face){
 m.elephantSilver||=new T.MeshStandardMaterial({color:'#c4cdd2',metalness:.72,roughness:.19});
 const root=new T.Group();root.name='Shiny silver elephant wall sculpture';root.position.set(face.x,2.45,face.z);root.rotation.y=face.rotation;group.add(root);
 mesh('box',m.wood,[1.64,1.24,.045],[0,0,0],root);mesh('box',m.linen,[1.5,1.1,.04],[0,0,.035],root);
 const sculpture=new T.Group();root.add(sculpture);
 const silver=(kind,size,pos)=>mesh(kind,m.elephantSilver,size,pos,sculpture);
 silver('sphere',[.43,.27,.10],[-.1,.06,.17]);silver('sphere',[.22,.23,.11],[.35,.12,.19]);silver('sphere',[.20,.24,.055],[.18,.13,.29]);
 for(const x of[-.38,-.20,.12,.27])silver('cylinder',[.062,.33,.065],[x,-.26,.17]);
 const trunk=new T.CatmullRomCurve3([new T.Vector3(.49,.10,.21),new T.Vector3(.54,-.09,.22),new T.Vector3(.58,-.28,.23),new T.Vector3(.68,-.24,.23)]);
 sculpture.add(new T.Mesh(new T.TubeGeometry(trunk,20,.048,8,false),m.elephantSilver));
 const tail=new T.CatmullRomCurve3([new T.Vector3(-.48,.1,.16),new T.Vector3(-.58,-.03,.17),new T.Vector3(-.59,-.18,.18)]);sculpture.add(new T.Mesh(new T.TubeGeometry(tail,10,.016,6,false),m.elephantSilver));
 const tusk=new T.Mesh(new T.ConeGeometry(.028,.19,12),m.elephantSilver);tusk.position.set(.47,-.02,.31);tusk.rotation.z=-.6;sculpture.add(tusk);
 mesh('sphere',m.dark,[.014,.014,.01],[.44,.19,.31],root);
 // Merge the sculpture once. Shared primitive geometries stay in the pool;
 // only temporary tube geometries and transformed clones are owned here.
 sculpture.updateMatrixWorld(true);const parts=[];for(const part of [...sculpture.children]){part.updateMatrix();const copy=part.geometry.clone();const geometry=copy.index?copy.toNonIndexed():copy;if(geometry!==copy)copy.dispose();parts.push(geometry.applyMatrix4(part.matrix));if(!part.geometry.userData.sharedPrimitive)part.geometry.dispose();part.removeFromParent();}
 const merged=mergeGeometries(parts,false);parts.forEach(p=>p.dispose());sculpture.add(new T.Mesh(merged,m.elephantSilver));return root;
}
