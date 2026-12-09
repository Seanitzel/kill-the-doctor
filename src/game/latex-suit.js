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

export function fitLatexSuit(model,{hips,neck,shoulder,point,skin,coordinates,skinned,mat,fabric}){
  const thigh={Left:point(model,'LeftUpLeg'),Right:point(model,'RightUpLeg')};
  const join=hips.y-.088,zipStop=shoulder.y-.205,collar=neck.y-.018;
  const rows=[
    [join,.169,.097,hips.z],[hips.y-.04,.174,.108,hips.z],
    [hips.y+.025,.163,.111,hips.z],[hips.y+.112,.112,.088,hips.z-.011],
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
    const pair=Math.exp(-sq((x-.067)/.046))+Math.exp(-sq((x+.067)/.046));
    const sternum=Math.exp(-sq(x/.031));
    const z=center+Math.sin(angle)*(depth+offset)+front*bust*(.089*pair-.014*sternum);
    const hipHeight=(1-T.MathUtils.smoothstep(y,join,hips.y+.035))*.041*Math.abs(Math.cos(angle));
    return [x,y+hipHeight,z];
  }
  function frontGap(t){
    const {x:y,y:radius}=radialCurve.getPoint(t);
    const opening=T.MathUtils.clamp((y-zipStop)/(collar-zipStop),0,1);
    const width=.103*opening**.74-.045*opening**3;
    return Math.asin(T.MathUtils.clamp(width/radius,0,.94));
  }
  function weights(p){
    const blend=T.MathUtils.smoothstep(p.y,hips.y+.025,shoulder.y-.063);
    const neckWeight=T.MathUtils.smoothstep(p.y,shoulder.y-.014,collar+.009);
    const upperLeg=.39*(1-T.MathUtils.smoothstep(p.y,join+.023,hips.y+.01));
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
      [join-.105,.084,.096,upper.clone().lerp(knee,.36)],
      [knee.y+.20,.074,.079,upper.clone().lerp(knee,.53)],
      [knee.y+.045,.059,.066,knee],
      [knee.y-.075,.055,.058,knee.clone().lerp(ankle,.16)],
      [ankle.y+.155,.052,.054,knee.clone().lerp(ankle,.65)],
      [ankle.y+.025,.041,.043,ankle],
    ];
    for(const [section,[y,rx,rz,axis]] of profile.entries()){
      const lower=1-T.MathUtils.smoothstep(y,knee.y-.09,knee.y+.10),pelvis=.23*T.MathUtils.smoothstep(y,knee.y+.16,join);
      const blend=[['Hips',pelvis],[side+'UpLeg',(1-pelvis)*(1-lower)],[side+'Leg',(1-pelvis)*lower]];
      const top=ring,subdivisions=section===0?12:1;
      for(let step=1;step<=subdivisions;step++){
        const fraction=step/subdivisions,round=T.MathUtils.smoothstep(fraction,0,1),next=[];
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
  const bodysuit=skinned(suit.geometry(),(_,i)=>suit.vertexWeights[i],fabric,'continuous latex bodysuit');
  bodysuit.userData.connectedHips=true;

  // Blend the chest up to the avatar's own neck rim. The rim supplies both
  // the unmodified skin texture coordinates and the original skin weights.
  const body=meshData(),points=coordinates(skin,model).points,neckUV=skin.geometry.getAttribute('uv');
  const skinIndices=skin.geometry.getAttribute('skinIndex'),skinWeights=skin.geometry.getAttribute('skinWeight');
  const rim=neckRim(skin,points).map(i=>({
    normal:new T.Vector3().fromBufferAttribute(skin.geometry.attributes.normal,i).normalize(),
    p:points[i],uv:[neckUV.getX(i),neckUV.getY(i)],
    angle:Math.PI*2+Math.atan2(points[i].z-(neck.z+.011),points[i].x),
    weights:[0,1,2,3].map(j=>[skin.skeleton.bones[skinIndices.getComponent(i,j)].name,skinWeights.getComponent(i,j)]),
  })).sort((a,b)=>a.angle-b.angle);
  const uv=[],necklineStart=.77;
  previous=null;
  for(let row=0;row<=steps;row++){
    const t=.41+.59*row/steps,ring=[];
    for(const {p,angle,uv:uvPoint,weights:nativeWeights} of rim){
      let v=contour(t,angle,-.005);
      const match=T.MathUtils.smoothstep(t,necklineStart,1);
      if(t>necklineStart){
        const start=new T.Vector3(...contour(necklineStart,angle,-.005));
        const before=new T.Vector3(...contour(necklineStart-.015,angle,-.005));
        const first=start.clone().addScaledVector(start.clone().sub(before),(1-necklineStart)/.045);
        const last=p.clone().add(new T.Vector3(0,-.022,0));
        v=new T.CubicBezierCurve3(start,first,last,p).getPoint((t-necklineStart)/(1-necklineStart)).toArray();
      }
      const bind=new Map(weights(new T.Vector3(...v)).map(([bone,weight])=>[bone,weight*(1-match)]));
      for(const [bone,weight] of nativeWeights)if(weight>0)bind.set(bone,(bind.get(bone)||0)+weight*match);
      ring.push(body.point(v,[...bind].sort((a,b)=>b[1]-a[1]).slice(0,4)));
      uv.push(...uvPoint);
    }
    ring.push(ring[0]);
    if(previous)body.bridge(previous,ring);
    previous=ring;
  }
  const bodyGeometry=body.geometry();
  bodyGeometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const chest=skinned(bodyGeometry,(_,i)=>body.vertexWeights[i],skin.material.clone(),'open neckline skin');
  // Both meshes use the avatar's bind space. Match the authored neck normals
  // at the join, then blend back to the chest surface over its upper rows.
  const normals=chest.geometry.attributes.normal,normal=new T.Vector3();
  for(let row=0;row<=steps;row++){
    const mix=T.MathUtils.smoothstep(row/steps,.77,1);
    if(!mix)continue;
    for(let col=0;col<rim.length;col++){
      const index=row*rim.length+col;
      normal.fromBufferAttribute(normals,index).lerp(rim[col].normal,mix).normalize();
      normals.setXYZ(index,normal.x,normal.y,normal.z);
    }
  }

  const metal=mat('#747982',{metalness:.64,roughness:.33});
  const zipper=meshData();
  for(let tooth=0;tooth<61;tooth++){
    const t=.28+tooth*.01165,gap=frontGap(t);
    for(const side of [-1,1]){
      const band=gap+.026,rings=[];
      for(const at of [t,t+.0038]){
        rings.push([-.013,.023].map(a=>zipper.point(contour(at,Math.PI/2+side*(band+a),.004))));
      }
      zipper.bridge(...(side>0?rings:rings.reverse()));
    }
  }
  skinned(zipper.geometry(),(_,i)=>zipper.vertexWeights[i],metal,'zipper teeth');
}
