import {addAmericanLandscape} from './landscape.js';
import {farHallGlass} from './wall-surfaces.js';
import {world,TILE,tileAt,key,floorOrdinal} from './layout.js';
import {addEveningWeather} from './evening-weather.js';
import {addNightSky} from './night-sky.js';
import * as T from 'three';
import {Batcher,material,mesh,sign} from './assets.js';
// Modular country identities alter the built environment without duplicating assets.
export function addSiteDetails(group,batch,m,layout,site){
 if(!site||layout.floor===3)return;
 if(site.id==='russia')addRussianCityscape(group,layout);
 const variant=site.index%5,ribs=0,accent=material(site.accent),warm=material(['#c4b8a3','#c6c7c0','#b6c6cb','#c8b8b0','#b5c6bc'][variant]);
 group.userData.architecture={country:site.id,variant,ribs,accent:site.accent};
 // Keep the atrium's country identification band completely clear. Accent
 // panels belong on the back faces above the skirting, not over text.
 for(const side of [-1,1])for(let i=0;i<2;i++){
  const x=side<0?-10.39:10.39,z=30+i*.85;
  batch.box(accent,x,.78,z,.06,.75,.30);
 }
 // Low relief department portal trim; it never narrows the walkable opening.
 for(const d of layout.doors.filter(d=>!d.id.endsWith('back'))){batch.box(accent,d.x,2.64,d.z,2.05,.06,.29);if(variant===1||variant===4)for(const side of [-1,1])batch.box(warm,d.x+side*1.04,1.34,d.z,.055,2.6,.23);}
}
export function addNightStreet(group,batch,m,site,layout={}){
 const story=!!group.userData.storyInterior;
 addNightSky(group,{story,country:site?.id});addEveningWeather(group,site?.id,{story});
 const floorCount=layout.publicFloors?.length||3;group.userData.exteriorFloors=floorCount;const facade=material('#617887'),window=material('#243d4e',{roughness:.25,metalness:.35}),lit=material('#c7c2a2',{emissive:'#c9b277',emissiveIntensity:.38});batch.box(material('#111e27'),0,-.25,40,220,.15,200);
 const profile=group.userData.interiorProfile;
 // The old shell sat BEHIND interior wall rails and omitted the door lintel.
 // Put its outer skin beyond the interior envelope; keep the same 6m portal.
 const frontZ=story?34.76:34.25,depth=story?.24:.22;
 const indoor=[...(layout.cells?.values()||[])].filter(c=>c.z<23&&!(layout.expanded&&c.z<3&&c.x<10));
 const left=story?Math.min(-30,...indoor.map(c=>world(c.x,c.z).x-TILE/2-.2)):-30,right=30;
 const sharedBlue=!story||!profile||['france','england'].includes(site?.id),top=sharedBlue?facade:m.wall,lower=sharedBlue?facade:m.lowerWall||m.wall,split=sharedBlue?1.12:profile.lowerHeight||1.12;
 for(const [lo,hi]of [[left,-1.5],[4.5,right]]){const x=(lo+hi)/2,width=hi-lo;batch.box(lower,x,split/2,frontZ,width,split,depth);batch.box(top,x,(split+3.6)/2,frontZ,width,3.6-split,depth);if(story&&!sharedBlue){batch.box(m.stripe,x,1.03,frontZ+.135,width,.13,.025);batch.box(m.trim,x,.08,frontZ+.135,width,.16,.025);}}
 if(story)batch.box(top,1.5,3.32,frontZ,6,.96,depth);
 const styled=addReferenceFacade(group,batch,site,left,right,frontZ+depth/2,floorCount);
 if(!styled)for(let floor=1;floor<floorCount;floor++){const y=floor*3.6;batch.box(facade,(left+right)/2,y+1.8,frontZ,right-left,3.6,depth);batch.box(m.steel,(left+right)/2,y,frontZ+.25,right-left,.16,.48);for(let x=Math.ceil((left+3)/3)*3;x<=right-3;x+=3){batch.box(m.steel,x,y+1.65,frontZ+.17,2.1,1.85,.08);batch.box((x+floor*3)%9===0?lit:window,x,y+1.65,frontZ+.23,1.95,1.7,.025);batch.box(m.steel,x,y+1.65,frontZ+.26,.05,1.75,.03);}}
 if(!styled)batch.box(m.steel,(left+right)/2,floorCount*3.6+.15,frontZ,right-left+1,.3,1.1);
 if(!profile?.glassEnds)for(const x of [left,right]){
  if(story&&!sharedBlue){
   batch.box(lower,x,split/2,2,.25,split,65.6);
   batch.box(top,x,(floorCount*3.6+split)/2,2,.25,floorCount*3.6-split,65.6);
  }else batch.box(facade,x,floorCount*1.8,2,.25,floorCount*3.6,story?65.6:64);
 }
 else for(const x of [left,right]){batch.box(facade,x,floorCount*3.6-.18,2,.25,.36,65.6);batch.box(facade,x,.12,2,.25,.24,65.6);}
 if(story){
  const inside=(x,z)=>{const p=tileAt(x,z),cell=layout.cells.get(key(p.x,p.z));return !!cell&&cell.z<23&&!(layout.expanded&&cell.z<3&&cell.x<10);};
  let sections=0;for(const wall of layout.walls.filter(w=>w.exterior&&w.z<=34.5)){if(profile?.glassEnds&&farHallGlass(layout,wall))continue;const horizontal=wall.axis==='x';for(const side of[-1,1]){const dx=horizontal?0:side*.3,dz=horizontal?side*.3:0;if(inside(wall.x+dx,wall.z+dz)||!inside(wall.x-dx,wall.z-dz))continue;const x=wall.x+dx*.7,z=wall.z+dz*.7,w=horizontal?TILE:.18,d=horizontal?.18:TILE;batch.box(lower,x,split/2,z,w,split,d);batch.box(top,x,(split+3.8)/2,z,w,3.8-split,d);sections++;}}
  group.userData.exteriorReturnSections=sections;
 }
 if(story)group.userData.entranceFinish={country:site?.id,sharedBlue,wall:top.color.getHexString(),lower:lower.color.getHexString(),frontZ,lintelBottom:2.84,left,right};

 const asphalt=material('#111820',{roughness:.95}),pavement=material('#657077',{roughness:.9}),yellow=material('#ffce68',{emissive:'#ffc44e',emissiveIntensity:2.8}),poles=material('#333e48',{metalness:.65}),line=material('#b7b4a4');
 batch.box(pavement,1.5,-.09,42.3,48,.14,8);batch.box(asphalt,1.5,-.13,53,65,.13,14);batch.box(m.steel,1.5,-.005,46.2,48,.14,.20);
 for(let x=-28;x<=30;x+=7)batch.box(line,x,-.055,53,3,.012,.14);
 for(let x=-21;x<=24;x+=3)batch.box(m.steel,x,-.012,42,.025,.01,7.9);
 // Poles stand on the pavement edge, outside the ambulance's swept turning lane.
 for(const x of [-5,10]){const lampZ=38.5;
 batch.cylinder(poles,x,2.4,lampZ,.075,4.8,.075);batch.box(poles,x,4.78,lampZ+.55,.15,.10,1.2);batch.box(poles,x,4.73,lampZ+1.1,.58,.14,.82);batch.box(yellow,x,4.65,lampZ+1.1,.48,.035,.70);
 batch.collider?.(x,lampZ,.18,.18,4.8,0,'streetlamp');
 const light=new T.PointLight('#ffd06c',22,17,2);light.position.set(x,4.4,lampZ+1.1);light.name='Warm yellow streetlamp';group.add(light);
 }
 if(site?.id==='america')addAmericanLandscape(group,batch);
 // Distant unlit facades remain cheap instanced silhouettes.
 for(let i=0;i<8;i++){const x=-25+i*8,height=5+(i%3)*2;batch.box(asphalt,x,height/2,64,6,height,3);for(let j=0;j<3;j++)batch.box(yellow,x-1.5+j*1.3,2.8,62.45,.30,.50,.035);}
 const label=sign('MAIN ENTRANCE / EXIT','AUTOMATIC DOORS',4.2,styled?.35:.58,{background:'#203b46',...(styled?{fontSize:54,subFontSize:31}:{})});label.name='Automatic entrance and exit header';label.position.set(1.5,styled?3.11:3.28,story?frontZ+depth/2+.025:34.35);label.rotation.y=story?0:Math.PI;group.add(label);if(story){const inside=sign('MAIN ENTRANCE / EXIT','AUTOMATIC DOORS',4.2,.58,{background:'#203b46'});inside.name='Entrance header · inside';inside.position.set(1.5,3.28,34.32);inside.rotation.y=Math.PI;group.add(inside);}
}

export function addRussianCityscape(group,layout){
 const facade=material('#617887',{roughness:.9}),window=material('#243d4e',{roughness:.4,metalness:.25}),lit=material('#c7c2a2',{emissive:'#c9b277',emissiveIntensity:.38}),poles=material('#333e48',{metalness:.65}),yellow=material('#ffce68',{emissive:'#ffc44e',emissiveIntensity:2.8});
 const skyline=new T.Group();skyline.name='Russian side-window cityscape';skyline.position.y=-floorOrdinal(layout.floor)*3.6;group.add(skyline);const city=new Batcher(skyline);
 for(const side of [-1,1]){for(let i=0;i<12;i++){const x=side*(48+(i%3)*14),z=-39+i*8,h=9+(i*7%22),w=6+(i%3)*2;city.box(facade,x,h/2,z,w,h,7);for(let y=2;y<h-1;y+=2.7)for(let col=-1;col<=1;col++)city.box((i+col+Math.round(y))%3?window:lit,x-side*(w/2+.03),y,z+col*1.7,.04,.85,.65);}
  for(const z of [-19,-3,13,27]){const x=side*38;city.cylinder(poles,x,2.4,z,.07,4.8,.07);city.box(poles,x-side*.5,4.8,z,1.2,.1,.15);city.box(yellow,x-side*.8,4.7,z,.7,.08,.5);}
 }
 if(layout.floor!==0)city.box(material('#111e27'),0,-.25,40,220,.15,200);
 city.finish();return skyline;
}

const FACADES={
 china:{stone:'#c5c7c2',frame:'#eff0e9',glass:'#477381',metal:'#5a6569'},
 russia:{stone:'#d4d9d7',frame:'#edf3f4',glass:'#335771',metal:'#42515b'},
 america:{stone:'#b8b6ad',frame:'#dfddd3',glass:'#427789',metal:'#425861'},
 romania:{stone:'#d9d6ce',frame:'#eee9dd',glass:'#46586b',metal:'#303c50'},
 england:{stone:'#bdb6aa',frame:'#767f85',glass:'#38545c',metal:'#564c40'},
};

const WINDOW_HALO_RADIUS = .28;
function windowHaloMaterial(){
 return new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
  uniforms:{radius:{value:WINDOW_HALO_RADIUS}},
  vertexShader:`
   varying vec2 windowUv;
   varying vec2 windowSize;
   void main(){
    windowUv=uv;
    windowSize=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
   }`,
  fragmentShader:`
   uniform float radius;
   varying vec2 windowUv;
   varying vec2 windowSize;
   void main(){
    vec2 fromCenter=abs(windowUv-.5);
    vec2 outside=max((fromCenter-.5)*windowSize+radius,vec2(0.0));
    float halo=1.0-smoothstep(0.0,radius,length(outside));
    float core=1.0-smoothstep(.05,.53,length(fromCenter));
    gl_FragColor=vec4(.78,.87,1.0,halo*(.075+.10*core));
    #include <colorspace_fragment>
   }`,
 });
}

function addReferenceFacade(group,batch,site,left,right,z,floors){
 const colours=FACADES[site?.id];if(!colours)return false;
 const [stone,frame,glass,metal]=Object.values(colours).map(colour=>material(colour));
 glass.roughness=.24;glass.metalness=.18;
 const china = site.id === 'china';
 const warm = china
   ? material('#edf4ff', {emissive:'#f4f8ff', emissiveIntensity:.83, roughness:.4, transparent:true, opacity:.375, depthWrite:false})
   : material('#a38654', {emissive:'#f4bb65', emissiveIntensity:.4});
 warm.name = 'Illuminated facade window';
 const glow=china?windowHaloMaterial():null;
 const glowBatch=glow?new Batcher(group):null;
 const trimLight=material('#f7e6bb',{emissive:'#ffd98e',emissiveIntensity:.35});
 const roof=floors*3.6,center=(left+right)/2,width=right-left,entry=1.5;
 const face=(m,x,y,w,h,depth=.15,offset=0)=>batch.box(m,x,y,z+offset+depth/2,w,h,depth);
 const canopy=(m,x,y,w,h,depth)=>face(m,x,y,w,h,depth,.06);
 const strip=(x,y,w,h,spacing,litEvery=0)=>{
   const count=Math.ceil(w/spacing),step=w/count;
   face(glass,x,y,w,h,.08,.19);
   for(let i=0;i<=count;i++){
     const pane=x-w/2+i*step;
     face(metal,pane,y,.07,h,.13,.23);
     if(litEvery&&i<count&&i%litEvery===0){
       // Blend the white pane once so the recessed glazing remains visible.
       if(china){
         batch.add('plane',warm,pane+step/2,y,z+.299,step-.105,h-.10,1);
         glowBatch.add('plane',glow,pane+step/2,y,z+.301,step-.105+2*WINDOW_HALO_RADIUS,h-.10+2*WINDOW_HALO_RADIUS,1);
       }
       else face(warm,pane+step/2,y,step-.105,h-.10,.025,.274);
     }
   }
 };
 const louvres=(x,y,w,h,spacing,depth=.45)=>{
   const count=Math.floor(w/spacing);
   for(let i=0;i<=count;i++)face(metal,x-w/2+i*w/count,y,.105,h,depth,.26);
 };
 const beam=(m,a,b,size)=>{
   const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start);
   const member=mesh('box',m,[size,delta.length(),size],start.lerp(end,.5).toArray(),group);
   member.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
 };
 // Each skin is outside the entrance wall, with the same clear portal below it.
 face(stone,center,(3.6+roof)/2,width,roof-3.6);
 for(const [lo,hi] of [[left,-1.65],[4.65,right]]){
   const x=(lo+hi)/2,w=hi-lo;
   face(stone,x,1.8,w,3.56,.14,.012);
   strip(x,1.68,w-.65,1.8,2.55,7);
 }
 face(frame,center,roof,width+.36,.32,.55);

 switch(site.id){
  case 'china': {
   // Tall offset glazed bay, pale frame and an independent louvred tower.
   const tower=entry-8.6,height=roof-.8;
   face(frame,tower,3.6+height/2,3.25,height,.86);
   face(metal,tower,3.6+height/2,1.95,height-.65,.12,.86);
   for(let y=4;y<roof+2.55;y+=.27)face(frame,tower,y,1.95,.04,.12,.97);
   strip(entry+2.5,(3.6+roof)/2,16,roof-4.1,3.2,4);
   for(let y=4.3;y<roof;y+=1.8)face(metal,entry+2.5,y,16,.085,.17,.28);
   for(const side of [-1,1])face(frame,entry+2.5+side*8.25,(3.6+roof)/2,.5,roof-3.6,.5);
   for(let y=5.4;y<roof;y+=3.6)for(const x of [left+7,right-6])strip(x,y,8.2,1.4,2.05,3);
   canopy(frame,entry,3.56,9,.36,2.65);
   break;
  }
  case 'russia': {
   // Symmetrical white portal frames with slate fins through the centre.
   const middle=(3.6+roof)/2;
   for(const [x,w] of [[entry,11],[entry-18,7],[entry+18,7]]){
     strip(x,middle,w,roof-4.15,1.58,5);
     if(x===entry)louvres(x,middle,w-.52,roof-4.1,.36);
     for(const side of [-1,1])face(frame,x+side*w/2,middle,.43,roof-3.6,.85);
     face(frame,x,roof+.15,w+.55,.38,1.25);
   }
   canopy(frame,entry,3.56,12,.4,3.35);
   break;
  }
  case 'america': {
   // Broad horizontal curtain-wall bands and a recessed rooftop plant room.
   for(let y=5.4;y<roof;y+=3.6){
     strip(center,y,width-1.4,1.46,2.55,8);
     face(frame,center,y-1.23,width,.53,.53);
     face(metal,center,y+.82,width-.85,.12,.64);
   }
   batch.box(stone,entry+13,roof+1.16,z-1.75,15,2.32,3.8);
   for(let y=roof+.35;y<roof+2.2;y+=.24)face(metal,entry+13,y,15,.06,.12,.15);
   canopy(frame,entry,3.5,15,.35,3.7);
   break;
  }
  case 'romania': {
   // Recessed dark screen with narrow golden reveals set in a stone frame.
   const centerY=(3.6+roof)/2,screen=34;
   face(metal,entry,centerY,screen,roof-4.05,.18,.11);
   louvres(entry,centerY,screen-.72,roof-4.35,.55,.74);
   for(const side of [-1,1])face(frame,entry+side*(screen/2+.25),centerY,.52,roof-3.5,.92);
   for(const [x,h] of [[entry-11,roof-5],[entry+12,roof-6.8]]){
     face(trimLight,x,3.92+h/2,.12,h,.1,1.02);
     face(trimLight,x+1.8,3.92+h,3.65,.12,.1,1.02);
   }
   for(let y=5.45;y<roof;y+=3.6){
     strip(left+5,y,6.1,1.28,1.45,4);
     strip(right-5,y,6.1,1.28,1.45,4);
   }
   canopy(frame,entry,3.51,16,.44,3.5);
   break;
  }
  case 'england': {
   // Glazed upper storeys beneath a continuous exposed truss canopy.
   for(let y=5.5;y<roof;y+=3.6)strip(center,y,width-3,2.65,2.5,4);
   canopy(frame,center,roof+.26,width-.6,.27,3.1);
   for(let x=left+3;x<right-2;x+=5.5){
     face(metal,x,(3.7+roof)/2,.21,roof-3.7,.35,.32);
     beam(metal,[x,roof-1.55,z+.43],[x-1.6,roof+.11,z+2.94],.125);
     beam(metal,[x,roof-1.55,z+.43],[x+1.6,roof+.11,z+2.94],.125);
   }
   canopy(metal,entry,3.53,14,.24,3.95);
   for(const x of [entry-5,entry,entry+5])face(trimLight,x,3.39,.72,.035,2.1,.3);
   break;
  }
 }
 for(const mesh of glowBatch?.finish()||[]){
   mesh.name='Chinese facade window glow';
   mesh.castShadow=false;
   mesh.receiveShadow=false;
   mesh.renderOrder=1;
 }
 group.userData.facadeCountry=site.id;
 return true;
}
