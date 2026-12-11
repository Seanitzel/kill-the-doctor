import * as T from 'three';

const samples=48, lifetime=3, spacing=lifetime/(samples-2), columns=11, filaments=4;

// Consecutive samples form continuous ribbons. Each sample keeps the position
// of the lit tip at emission so smoke already in the air stays in world space.
export class SmokePlume extends T.Mesh {
  constructor({breath=false}={}){
    const geometry=new T.InstancedBufferGeometry(),vertices=[],indices=[];
    for(let row=0;row<samples;row++){
      for(let col=0;col<columns;col++){
        vertices.push(col/(columns-1)*2-1,0,0);
        if(row&&col){
          const i=row*columns+col;
          indices.push(i-columns-1,i-1,i-columns,i-columns,i-1,i);
        }
      }
    }
    geometry.setIndex(indices);
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('origin',new T.Float32BufferAttribute(samples*columns*3,3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('drift',new T.Float32BufferAttribute(samples*columns*3,3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('birth',new T.Float32BufferAttribute(samples*columns,1).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('density',new T.Float32BufferAttribute(samples*columns,1).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('filament',new T.InstancedBufferAttribute(new Float32Array([0,1,2,3]),1));
    geometry.instanceCount=filaments;
    geometry.setDrawRange(0,0);
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,uniforms:{time:{value:0},breath:{value:Number(breath)}},
      vertexShader:`
        attribute vec3 origin;
        attribute vec3 drift;
        attribute float birth;
        attribute float density;
        attribute float filament;
        uniform float time;
        uniform float breath;
        varying float age;
        varying float across;
        varying float phase;
        varying float strength;
        void main(){
          across=position.x;
          age=clamp((time-birth)/${lifetime.toFixed(1)},0.,1.);
          float branch=filament*2.39996;
          phase=birth*1.42+branch+age*15.;
          float spread=smoothstep(.04,.92,age);
          float curl=sin(age*14.+birth*1.5);
          float roll=spread*(.042+.098*curl+.055*sin(phase));
          vec3 center=origin+vec3(
            roll,
            mix(1.07*pow(age,1.10),.68*pow(age,1.65),breath),
            spread*(.095*cos(age*13.+birth*1.3)+.048*cos(phase))
          )+drift*(1.-exp(-age*5.1));
          float width=(mix(.003,.037,breath)+mix(.100,.175,breath)*spread)*(1.+.30*sin(phase));
          vec4 view=viewMatrix*vec4(center,1.);
          float fold=phase+across*1.65;
          view.x+=across*width*(.62+.38*cos(fold));
          view.y+=across*width*(.52*sin(phase)+.14*sin(fold));
          view.z+=across*width*.74*sin(fold);
          strength=density*(1.-.16*filament)*(.77+.23*cos(phase*1.13));
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        varying float age;
        varying float across;
        varying float phase;
        varying float strength;
        uniform float breath;
        void main(){
          float edge=1.-smoothstep(.26,1.,abs(across));
          float fold=.32*sin(phase*.74)+.13*sin(phase*1.91);
          float core=across-fold,feather=across+fold*.45;
          float filament=exp(-24.*core*core);
          float halo=exp(-4.5*feather*feather);
          float fade=smoothstep(0.,.018,age)*exp(-3.4*age)*(1.-smoothstep(.62,1.,age));
          float thinning=smoothstep(.23,.76,age)*smoothstep(.12,.91,sin(phase*1.81+across));
          float alpha=edge*fade*strength*(1.-.78*thinning)*mix(.24*filament+.075*halo,.13*filament+.18*halo,breath);
          gl_FragColor=vec4(.67,.72,.76,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    super(geometry,material);
    this.frustumCulled=false;
    this.previous=new T.Vector3();
    this.previousDrift=new T.Vector3();
    this.drifts=Array.from({length:samples-1},()=>new T.Vector3());
    this.strengths=new Float32Array(samples-1);
    this.points=Array.from({length:samples-1},()=>new T.Vector3());
    this.births=new Float64Array(samples-1);
    this.reset();
  }
  clone(){return new T.Mesh(this.geometry,this.material).copy(this,false);}
  reset(){this.lastTime=null;this.lastEmission=-Infinity;this.geometry.setDrawRange(0,0);}
  emit(now,origin,strength=1,direction=null){
    if(this.lastTime===null||now<this.lastTime||now-this.lastTime>lifetime){
      this.reset();
      if(!origin){this.visible=false;return;}
      this.births.fill(-Infinity);
      this.next=now;this.slot=0;this.filled=0;this.previous.copy(origin||this.previous);this.lastTime=now;
    }
    if(origin)this.lastEmission=now;
    if(now-this.lastEmission>=lifetime){this.reset();this.visible=false;return;}
    this.visible=true;
    const motion=origin?this.previous.distanceTo(origin)/Math.max(now-this.lastTime,1/60):0;
    // Thin the source as the hand sweeps through the air. Old smoke still
    // rises from the positions where it was released.
    const densityScale=1-.94*T.MathUtils.smoothstep(motion,.22,.85);
    while(this.next<=now){
      const t=(this.next-this.lastTime)/(now-this.lastTime||1);
      this.points[this.slot].lerpVectors(this.previous,origin||this.previous,t);
      if(direction)this.drifts[this.slot].copy(direction).multiplyScalar(.54);
      else this.drifts[this.slot].set(0,0,0);
      this.strengths[this.slot]=origin?densityScale*strength:0;
      this.births[this.slot]=this.next;
      this.filled=Math.min(this.filled+1,this.points.length);
      this.next+=spacing;this.slot=(this.slot+1)%this.points.length;
    }
    const {birth,density,origin:positions,drift}=this.geometry.attributes;
    let preceding=origin||this.previous;
    for(let row=0;row<samples;row++){
      const slot=(this.slot-row+this.points.length)%this.points.length;
      const recorded=row&&Number.isFinite(this.births[slot]);
      const point=recorded?this.points[slot]:origin||this.previous;
      const time=recorded?this.births[slot]:row?now-lifetime-1:now;
      const velocity=recorded?this.drifts[slot]:this.previousDrift;
      const concentration=(recorded?this.strengths[slot]:origin?strength*densityScale:0)*(1-T.MathUtils.smoothstep(point.distanceTo(preceding),.045,.10));
      preceding=point;
      for(let col=0;col<columns;col++){
        const vertex=row*columns+col;
        positions.setXYZ(vertex,point.x,point.y,point.z);
        drift.setXYZ(vertex,velocity.x,velocity.y,velocity.z);
        birth.setX(vertex,time);
        density.setX(vertex,concentration);
      }
    }
    positions.needsUpdate=birth.needsUpdate=density.needsUpdate=drift.needsUpdate=true;
    this.geometry.setDrawRange(0,this.filled*(columns-1)*6);
    this.material.uniforms.time.value=now;
    if(origin)this.previous.copy(origin);
    if(direction)this.previousDrift.copy(direction).multiplyScalar(.54);
    this.lastTime=now;
  }
}
