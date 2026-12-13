import * as T from 'three';

// The skin GLB has an open edge around the base of the neck. Duplicate
// vertex positions along its UV seams count as a single edge here.
function neckRim(skin,points){
  const keys=points.map(p=>p.toArray().map(n=>Math.round(n*1e5)).join(','));
  const edges=new Map(),indices=skin.geometry.index.array;
  for(let i=0;i<indices.length;i+=3){
    for(let side=0;side<3;side++){
      const a=indices[i+side],b=indices[i+(side+1)%3];
      const edge=[keys[a],keys[b]].sort().join(';');
      edges.set(edge,edges.has(edge)?null:[a,b]);
    }
  }
  const base=Math.min(...points.map(p=>p.y)),rim=new Map();
  for(const edge of edges.values())for(const i of edge||[]){
    if(points[i].y<base+.055)rim.set(keys[i],i);
  }
  return [...rim.values()];
}

export function fitLatexSuit(model,{hips,neck,shoulder,point,skin,bottom,coordinates,inverseSkinMatrix,skinned,mat,fabric}){
  const thigh={Left:point(model,'LeftUpLeg'),Right:point(model,'RightUpLeg')};
  const join=hips.y-.088,zipStop=shoulder.y-.205,collar=neck.y-.018;
  const rows=[
    [join,.152,.085,hips.z+.008],[hips.y-.04,.163,.103,hips.z+.003],
    [hips.y+.025,.157,.101,hips.z],[hips.y+.112,.112,.088,hips.z-.011],
    [zipStop,.121,.099,hips.z-.023],[shoulder.y-.137,.137,.102,neck.z+.014],
    [shoulder.y-.065,.141,.093,neck.z+.008],[shoulder.y+.006,.131,.062,neck.z+.009],
    [collar,.060,.049,neck.z+.009],
  ];
  const radialCurve=new T.SplineCurve(rows.map(([y,x])=>new T.Vector2(y,x)));
  const depthCurve=new T.SplineCurve(rows.map(([y,,z])=>new T.Vector2(y,z)));
  const centerCurve=new T.SplineCurve(rows.map(([y,,,z])=>new T.Vector2(y,z)));
  const sq=n=>n*n;
  function contour(t,angle,offset=0){
    const {x:y,y:radius}=radialCurve.getPoint(t),depth=depthCurve.getPoint(t).y,center=centerCurve.getPoint(t).y;
    const x=Math.cos(angle)*(radius+offset),front=Math.max(0,Math.sin(angle));
    const bust=Math.exp(-sq((y-shoulder.y+.123)/.083));
    const pair=Math.exp(-sq((x-.064)/.048))+Math.exp(-sq((x+.064)/.048));
    const sternum=Math.exp(-sq(x/.023));
    const rear=Math.max(0,-Math.sin(angle));
    const seat=Math.exp(-sq((y-hips.y+.022)/.069));
    const glutes=Math.exp(-sq((x-.077)/.054))+Math.exp(-sq((x+.077)/.054));
    const z=center+Math.sin(angle)*(depth+offset)+front*bust*(.102*pair-.021*sternum)-.018*rear*seat*glutes;
    const hipHeight=(1-T.MathUtils.smoothstep(y,join,hips.y+.035))*.025*Math.abs(Math.cos(angle));
    return [x,y+hipHeight,z];
  }
  function frontGap(t){
    const {x:y,y:radius}=radialCurve.getPoint(t);
    const opening=T.MathUtils.clamp((y-zipStop)/(collar-zipStop),0,1);
    const width=.087*T.MathUtils.smoothstep(opening,0,.64)-.036*T.MathUtils.smoothstep(opening,.62,1);
    return Math.asin(T.MathUtils.clamp(width/radius,0,.94));
  }
  function weights(p){
    const blend=T.MathUtils.smoothstep(p.y,hips.y+.025,shoulder.y-.063);
    const neckWeight=T.MathUtils.smoothstep(p.y,shoulder.y-.014,collar+.009);
    const upperLeg=.52*(1-T.MathUtils.smoothstep(p.y,join,hips.y+.018));
    if(upperLeg>0){
      const left=T.MathUtils.smoothstep(p.x,-.071,.071);
      return [['Hips',1-upperLeg],['LeftUpLeg',upperLeg*left],['RightUpLeg',upperLeg*(1-left)]];
    }
    return [['Hips',(1-blend)*(1-neckWeight)],['Spine2',blend*(1-neckWeight)],['Neck',neckWeight]];
  }
  const columns=64,steps=60;
  function meshData(){
    const vertices=[],indices=[],vertexWeights=[];
    return {
      point(p,blend=weights(new T.Vector3(...p))){
        const index=vertices.length/3;
        vertices.push(...p);vertexWeights.push(blend);
        return index;
      },
      position(i){return vertices.slice(i*3,i*3+3);},
      bridge(a,b){
        for(let i=1;i<a.length;i++)indices.push(a[i-1],b[i-1],a[i],a[i],b[i-1],b[i]);
      },
      smoothAround(height,width){
        const neighbors=Array.from({length:vertices.length/3},()=>new Set());
        for(let i=0;i<indices.length;i+=3)for(let side=0;side<3;side++){
          const a=indices[i+side],b=indices[i+(side+1)%3];
          neighbors[a].add(b);neighbors[b].add(a);
        }
        for(let pass=0;pass<8;pass++){
          const last=vertices.slice();
          for(let i=0;i<neighbors.length;i++){
            const strength=.6*(1-T.MathUtils.smoothstep(Math.abs(last[i*3+1]-height),width/2,width));
            if(!strength)continue;
            for(let axis=0;axis<3;axis++){
              let sum=0;
              for(const j of neighbors[i])sum+=last[j*3+axis];
              const index=i*3+axis;
              vertices[index]=T.MathUtils.lerp(last[index],sum/neighbors[i].size,strength);
            }
          }
        }
      },
      geometry(){
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        g.setIndex(indices);
        return g;
      },
      vertexWeights,
    };
  }
  const suit=meshData();
  let previous=null,hip=null;
  for(let row=0;row<=steps;row++){
    const t=row/steps,gap=frontGap(t),ring=[];
    for(let col=0;col<=columns;col++){
      if(col===columns&&gap===0){ring.push(ring[0]);continue;}
      const angle=Math.PI/2+gap+(Math.PI*2-2*gap)*col/columns;
      ring.push(suit.point(contour(t,angle)));
    }
    if(previous)suit.bridge(previous,ring);
    else hip=ring;
    previous=ring;
  }

  // Both thighs share the same hip and crotch vertices with the torso shell.
  const front=contour(0,Math.PI/2),back=contour(0,Math.PI*1.5);
  const seam=[hip[columns/2]];
  for(let i=1;i<columns/2;i++){
    const t=i/(columns/2);
    seam.push(suit.point([0,join-.028*Math.sin(Math.PI*t),T.MathUtils.lerp(back[2],front[2],t)]));
  }
  seam.push(hip[0]);
  for(const side of ['Right','Left']){
    const right=side==='Right',start=right?Math.PI/2:Math.PI*1.5;
    let ring=right?[...hip.slice(0,columns/2+1),...seam.slice(1)]:[...hip.slice(columns/2),...seam.slice(0,-1).reverse()];
    const upper=thigh[side],knee=point(model,side+'Leg'),ankle=point(model,side+'Foot');
    const profile=[
      [join-.095,.080,.089,-.006],
      [knee.y+.20,.072,.077,0],
      [knee.y+.075,.063,.068,.002],
      [knee.y,.054,.059,.005],
      [knee.y-.085,.052,.057,-.004],
      [ankle.y+.185,.047,.051,-.012],
      [ankle.y+.085,.040,.044,-.005],
      [ankle.y+.025,.038,.041,0],
    ].map(([y,rx,rz,offset])=>{
      const [from,to]=y>knee.y?[upper,knee]:[knee,ankle];
      const axis=from.clone().lerp(to,T.MathUtils.clamp((from.y-y)/(from.y-to.y),0,1));
      axis.z+=offset;
      return [y,rx,rz,axis];
    });
    for(const [section,[y,rx,rz,axis]] of profile.entries()){
      const lower=1-T.MathUtils.smoothstep(y,knee.y-.09,knee.y+.10),pelvis=.23*T.MathUtils.smoothstep(y,knee.y+.16,join);
      const blend=[['Hips',pelvis],[side+'UpLeg',(1-pelvis)*(1-lower)],[side+'Leg',(1-pelvis)*lower]];
      const top=ring,subdivisions=section===0?12:4;
      for(let step=1;step<=subdivisions;step++){
        const fraction=step/subdivisions,round=section===0?T.MathUtils.smoothstep(fraction,0,1):fraction,next=[];
        for(let col=0;col<columns;col++){
          const angle=start+col/columns*Math.PI*2;
          const leg=[axis.x+Math.cos(angle)*rx,y,axis.z+Math.sin(angle)*rz];
          if(step===subdivisions){
            next.push(suit.point(leg,blend));
            continue;
          }
          const [x,topY,z]=suit.position(top[col]);
          const p=[T.MathUtils.lerp(x,leg[0],round),T.MathUtils.lerp(topY,y,fraction),T.MathUtils.lerp(z,leg[2],round)];
          const bind=new Map(suit.vertexWeights[top[col]].map(([bone,weight])=>[bone,weight*(1-round)]));
          for(const [bone,weight] of blend)if(weight>0)bind.set(bone,(bind.get(bone)||0)+weight*round);
          next.push(suit.point(p,[...bind]));
        }
        next.push(next[0]);
        suit.bridge(next,ring);
        ring=next;
      }
    }
  }
  suit.smoothAround(join,.114);
  const geometry=suit.geometry();
  if(bottom)fitSeat(geometry,coordinates(bottom,model).points,hips);
  const bodysuit=skinned(geometry,(_,i)=>suit.vertexWeights[i],fabric,'continuous latex bodysuit');
  bodysuit.userData.connectedHips=true;

  extendNeckSkin(model,skin,neck,{coordinates,inverseSkinMatrix,contour,weights,steps});

  const metal=mat('#747982',{metalness:.64,roughness:.33});
  const zipper=meshData();
  for(let tooth=0;tooth<61;tooth++){
    const t=.30+tooth*.0113;
    for(const side of [-1,1]){
      const rings=[];
      for(const at of [t,t+.0038]){
        const edge=frontGap(at);
        rings.push([.01,.033].map(a=>zipper.point(contour(at,Math.PI/2+side*(edge+a),.0024))));
      }
      zipper.bridge(...(side>0?rings:rings.reverse()));
    }
  }
  skinned(zipper.geometry(),(_,i)=>zipper.vertexWeights[i],metal,'zipper teeth');
}

// Use the original fitted trousers as a reference for the seated volume.
// Apply the contour to the linked suit vertices through both upper thighs.
function fitSeat(geometry, reference, hips) {
  const hipBand=reference.filter(p=>Math.abs(p.y-hips.y+.018)<.06);
  if(!hipBand.length)return;
  const back=hipBand.filter(p=>Math.abs(p.x)>.036&&Math.abs(p.x)<.14);
  const rearDepth=Math.min(.032,(hips.z-Math.min(...back.map(p=>p.z),hips.z))*.26);
  const hipWidth=Math.max(0,Math.max(...hipBand.map(p=>Math.abs(p.x)))-.16)*.54;
  const position=geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const height=y-hips.y;
    const seat=Math.exp(-((height+.048)**2)/.074**2);
    const cheek=Math.exp(-((Math.abs(x)-.072)**2)/.049**2);
    const rear=T.MathUtils.smoothstep(hips.z-z,.025,.087);
    const side=T.MathUtils.smoothstep(Math.abs(x),.052,.152);
    position.setXYZ(i,x+Math.sign(x)*hipWidth*seat*side,y,z-rearDepth*seat*cheek*rear);
  }
}

// Extend the avatar's original indexed skin through the opening. The original
// neck rim becomes the last row of the chest, with the same joints and normals.
function extendNeckSkin(model,skin,neck,{coordinates,inverseSkinMatrix,contour,weights,steps}){
  const {points,matrix}=coordinates(skin,model),source=skin.geometry;
  const {position,normal,uv,skinIndex,skinWeight}=source.attributes,count=position.count;
  const rim=neckRim(skin,points).map(index=>({
    index,
    point:points[index],
    angle:Math.atan2(points[index].z-neck.z-.011,points[index].x-neck.x),
  })).sort((a,b)=>a.angle-b.angle);
  if(rim.length<3)return;

  const positions=[],originalNormals=[],texcoords=[],joints=[],influences=[],skinBlend=[],indices=Array.from(source.index.array);
  // The neck and chest are one continuous surface with the selected skin
  // albedo. Fade into the original facial detail above the jaw.
  for(let i=0;i<count;i++){
    positions.push(position.getX(i),position.getY(i),position.getZ(i));
    originalNormals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
    texcoords.push(uv.getX(i),uv.getY(i));
    skinBlend.push(1-T.MathUtils.smoothstep(points[i].y,neck.y+.036,neck.y+.098));
    for(let component=0;component<4;component++){
      joints.push(skinIndex.getComponent(i,component));influences.push(skinWeight.getComponent(i,component));
    }
  }

  const stretchFrom=.75,subdivisions=3,sections=[];
  const bones=new Map(skin.skeleton.bones.map((bone,index)=>[bone.name,index]));
  const texel=[0,0];
  for(let i=0;i<rim.length;i++){
    const a=rim[i],b=rim[(i+1)%rim.length];
    for(let k=0;k<subdivisions;k++){
      const u=k/subdivisions,point=a.point.clone().lerp(b.point,u);
      const angle=T.MathUtils.lerp(a.angle,b.angle+(b.angle<a.angle?Math.PI*2:0),u);
      const lower=new T.Vector3(...contour(stretchFrom,angle,-.0045));
      const preceding=new T.Vector3(...contour(stretchFrom-.015,angle,-.0045));
      const nativeNormal=new T.Vector3().fromBufferAttribute(normal,a.index)
        .lerp(new T.Vector3().fromBufferAttribute(normal,b.index),u).normalize();
      const neckNormal=nativeNormal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(matrix));
      const slope=new T.Vector3(0,1,0).addScaledVector(neckNormal,-neckNormal.y).normalize();
      const profile=new T.CubicBezierCurve3(
        lower,lower.clone().addScaledVector(lower.clone().sub(preceding),4.2),
        point.clone().addScaledVector(slope,-.034),point
      );
      sections.push({angle,a,b,u,nativeNormal,profile});
    }
  }
  const width=sections.length;
  for(let row=0;row<steps;row++){
    const t=.41+.59*row/steps,neckWeight=T.MathUtils.smoothstep(t,stretchFrom,1);
    for(let col=0;col<width;col++){
      const {angle,a,b,u,profile}=sections[col];
      const p=t>stretchFrom?profile.getPoint((t-stretchFrom)/(1-stretchFrom)):new T.Vector3(...contour(t,angle,-.0045));
      positions.push(...p);texcoords.push(...texel);skinBlend.push(1);
      const blend=new Map(weights(p).map(([bone,weight])=>[bones.get(bone),weight*(1-neckWeight)]));
      for(const [index,scale] of [[a.index,1-u],[b.index,u]])for(let j=0;j<4;j++){
        const joint=skinIndex.getComponent(index,j),weight=skinWeight.getComponent(index,j)*scale*neckWeight;
        if(weight>0)blend.set(joint,(blend.get(joint)||0)+weight);
      }
      const strongest=[...blend].sort((a,b)=>b[1]-a[1]).slice(0,4);
      const total=strongest.reduce((sum,entry)=>sum+entry[1],0)||1;
      for(let j=0;j<4;j++){
        joints.push(strongest[j]?.[0]||0);influences.push((strongest[j]?.[1]||0)/total);
      }
      if(row>0){
        const up=count+row*width+col,upNext=count+row*width+(col+1)%width;
        indices.push(up-width,up,upNext-width,upNext-width,up,upNext);
      }
    }
  }
  const upper=count+(steps-1)*width;
  for(let i=0;i<rim.length;i++){
    const a=rim[i].index,b=rim[(i+1)%rim.length].index;
    for(let k=0;k<subdivisions;k++){
      const col=i*subdivisions+k;
      indices.push(upper+col,a,upper+(col+1)%width);
    }
    indices.push(upper+(i+1)*subdivisions%width,a,b);
  }

  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(texcoords,2));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(influences,4));
  geometry.setAttribute('neckSkinBlend',new T.Float32BufferAttribute(skinBlend,1));
  geometry.setIndex(indices);
  skin.geometry=geometry;
  if(skin.userData.appearanceGeometryOwned)source.dispose();
  skin.userData.appearanceGeometryOwned=true;
  skin.userData.premiumOutfit='latex';
  const attr=geometry.attributes.position,modelToSkin=matrix.clone().invert(),p=new T.Vector3();
  for(let i=count;i<attr.count;i++){
    p.fromBufferAttribute(attr,i).applyMatrix4(modelToSkin).applyMatrix4(inverseSkinMatrix(skin,i));
    attr.setXYZ(i,p.x,p.y,p.z);
  }
  geometry.computeVertexNormals();
  const normals=geometry.attributes.normal;
  normals.array.set(originalNormals);
  for(let row=0;row<steps;row++){
    const blend=T.MathUtils.smoothstep(row/steps,.74,1);
    if(!blend)continue;
    for(let col=0;col<width;col++){
      const i=count+row*width+col;
      p.fromBufferAttribute(normals,i).lerp(sections[col].nativeNormal,blend).normalize();
      normals.setXYZ(i,p.x,p.y,p.z);
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  applyContinuousSkinFinish(skin.material);
}

// The chest is an extension of the head mesh, so both areas use one pigment
// and one incident-light sample. The local diffuse response still shows the
// shape of the nose, jaw, neck and chest at every pose.
function applyContinuousSkinFinish(material) {
  material.normalMap = null;
  material.roughnessMap = null;
  material.aoMap = null;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float neckSkinBlend;
        varying float vNeckSkinBlend;
        varying vec3 vSkinLightOrigin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNeckSkinBlend = neckSkinBlend;
        vSkinLightOrigin = (modelViewMatrix * vec4(0., 1.50, 0., 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vNeckSkinBlend;
        varying vec3 vSkinLightOrigin;`)
      .replace('#include <map_fragment>', T.ShaderChunk.map_fragment.replace(
        'diffuseColor *= sampledDiffuseColor;',
        // Only facial marks use the atlas. Its baked skin shading never
        // multiplies the selected complexion.
        `float facialMark = 1.0 - smoothstep(.32, .52, sampledDiffuseColor.r);
         diffuseColor.rgb *= 1.0 - .24 * facialMark * (1.0 - vNeckSkinBlend);
         diffuseColor.a *= sampledDiffuseColor.a;`
      ))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Sample broad light at the base of the neck for the whole skin.
        // This keeps small highlights and shadows on the local surface from
        // turning into a different complexion across the zipper opening.
        const vec3 skinLuma = vec3(.2126, .7152, .0722);
        vec3 skinIrradiance = ambientLightColor;
        #if NUM_HEMI_LIGHTS > 0
          for (int i = 0; i < NUM_HEMI_LIGHTS; i++)
            skinIrradiance += mix(hemisphereLights[i].groundColor, hemisphereLights[i].skyColor, .5);
        #endif
        #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++)
            skinIrradiance += directionalLights[i].color * .38;
        #endif
        IncidentLight skinIncident;
        #if NUM_POINT_LIGHTS > 0
          for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
            getPointLightInfo(pointLights[i], vSkinLightOrigin, skinIncident);
            skinIrradiance += skinIncident.color * .30;
          }
        #endif
        #if NUM_SPOT_LIGHTS > 0
          for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
            getSpotLightInfo(spotLights[i], vSkinLightOrigin, skinIncident);
            skinIrradiance += skinIncident.color * .22;
          }
        #endif
        float broadLight = dot(skinIrradiance, skinLuma) * RECIPROCAL_PI;
        float localLight = dot(reflectedLight.indirectDiffuse + reflectedLight.directDiffuse, skinLuma)
          / max(dot(diffuseColor.rgb, skinLuma), .0001);
        // Use neutral irradiance so blue or amber highlights do not tint one
        // part of the connected skin differently from the rest.
        float lightRatio = max(.025, localLight / max(broadLight, .0001));
        float skinLight = broadLight * pow(lightRatio, .57);
        reflectedLight.indirectDiffuse = diffuseColor.rgb * skinLight;
        reflectedLight.directDiffuse = vec3(0.);
        reflectedLight.directSpecular *= .14;
        reflectedLight.indirectSpecular *= .14;
      `);
  };
}
