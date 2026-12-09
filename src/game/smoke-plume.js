import * as T from 'three';

const samples=48, lifetime=3, spacing=lifetime/(samples-2), columns=11, filaments=4;

// Consecutive samples form continuous ribbons. Each sample keeps the position
// of the lit tip at emission so smoke already in the air stays in world space.
export class SmokePlume extends T.Mesh {
  constructor(){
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
    geometry.setAttribute('birth',new T.Float32BufferAttribute(samples*columns,1).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('density',new T.Float32BufferAttribute(samples*columns,1).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('filament',new T.InstancedBufferAttribute(new Float32Array([0,1,2,3]),1));
    geometry.instanceCount=filaments;
    geometry.setDrawRange(0,0);
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,uniforms:{time:{value:0}},
      vertexShader:`
        attribute vec3 origin;
        attribute float birth;
        attribute float density;
        attribute float filament;
        uniform float time;
        varying float age;
        varying float across;
        varying float phase;
        varying float strength;
        void main(){
          across=position.x;
          age=clamp((time-birth)/${lifetime.toFixed(1)},0.,1.);
          float branch=filament*2.39996;
          phase=birth*1.25+branch+age*20.;
          float spread=smoothstep(0.,.68,age);
          float bend=sin(age*19.+birth*1.34);
          vec3 center=origin+vec3(
            spread*(.064+.116*bend+.068*sin(phase)),
            .99*pow(age,.94)+.035*spread*sin(phase*1.16),
            spread*(.10*cos(age*14.+birth*1.2)+.060*cos(phase))
          );
          float taper=smoothstep(.65,1.,age);
          float width=(.003+.069*spread)*(1.+.30*sin(phase))*(1.-.38*taper);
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
        void main(){
          float edge=1.-smoothstep(.26,1.,abs(across));
          float fold=.32*sin(phase*.74)+.13*sin(phase*1.91);
          float core=across-fold,feather=across+fold*.45;
          float filament=exp(-24.*core*core);
          float halo=exp(-4.5*feather*feather);
          float fade=smoothstep(0.,.024,age)*(1.-smoothstep(.47,1.,age));
          float thinning=smoothstep(.32,.87,age)*smoothstep(.17,.94,sin(phase*1.81+across));
          float alpha=edge*fade*strength*(1.-.64*thinning)*(.212*filament+.09*halo);
          gl_FragColor=vec4(.67,.72,.76,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    super(geometry,material);
    this.frustumCulled=false;
    this.previous=new T.Vector3();
    this.points=Array.from({length:samples-1},()=>new T.Vector3());
    this.births=new Float64Array(samples-1);
    this.reset();
  }
  clone(){return new T.Mesh(this.geometry,this.material).copy(this,false);}
  reset(){this.lastTime=null;}
  emit(now,origin){
    if(this.lastTime===null||now<this.lastTime||now-this.lastTime>lifetime){
      this.births.fill(-Infinity);
      this.next=now;this.slot=0;this.filled=0;this.previous.copy(origin);this.lastTime=now;
    }
    while(this.next<=now){
      const t=(this.next-this.lastTime)/(now-this.lastTime||1);
      this.points[this.slot].lerpVectors(this.previous,origin,t);
      this.births[this.slot]=this.next;
      this.filled=Math.min(this.filled+1,this.points.length);
      this.next+=spacing;this.slot=(this.slot+1)%this.points.length;
    }
    const {birth,density,origin:positions}=this.geometry.attributes;
    let preceding=origin;
    for(let row=0;row<samples;row++){
      const slot=(this.slot-row+this.points.length)%this.points.length;
      const recorded=row&&Number.isFinite(this.births[slot]);
      const point=recorded?this.points[slot]:origin;
      const time=recorded?this.births[slot]:row?now-lifetime-1:now;
      const concentration=1-.63*T.MathUtils.smoothstep(point.distanceTo(preceding),.025,.095);
      preceding=point;
      for(let col=0;col<columns;col++){
        const vertex=row*columns+col;
        positions.setXYZ(vertex,point.x,point.y,point.z);
        birth.setX(vertex,time);
        density.setX(vertex,concentration);
      }
    }
    positions.needsUpdate=birth.needsUpdate=density.needsUpdate=true;
    this.geometry.setDrawRange(0,this.filled*(columns-1)*6);
    this.material.uniforms.time.value=now;this.previous.copy(origin);this.lastTime=now;
  }
}
