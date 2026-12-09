import * as T from 'three';

const count=48, lifetime=2.8, spacing=lifetime/count;

// Each wisp keeps its emission point when the hand lowers or the player turns.
// The soft density field evolves inside a camera-facing quad of world-space size.
export class SmokePlume extends T.Mesh {
  constructor(){
    const geometry=new T.InstancedBufferGeometry();
    const quad=new T.PlaneGeometry(1,1);
    geometry.index=quad.index;
    geometry.setAttribute('position',quad.attributes.position);
    geometry.setAttribute('uv',quad.attributes.uv);
    const origins=new T.InstancedBufferAttribute(new Float32Array(count*3),3);
    const births=new T.InstancedBufferAttribute(new Float32Array(count).fill(-100),1);
    geometry.setAttribute('origin',origins.setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('birth',births.setUsage(T.DynamicDrawUsage));
    geometry.instanceCount=count;
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{time:{value:0}},
      vertexShader:`
        attribute vec3 origin;
        attribute float birth;
        uniform float time;
        varying vec2 st;
        varying float age;
        varying float phase;
        void main(){
          st=uv*2.-1.;
          age=clamp((time-birth)/2.8,0.,1.);
          phase=birth*1.7;
          vec3 center=origin;
          center.y+=age*(.68+.1*age);
          center.x+=age*(.09+.12*sin(phase+age*6.));
          center.z+=age*.10*sin(phase*.83+age*4.);
          vec4 view=viewMatrix*vec4(center,1.);
          view.xy+=position.xy*(.035+.40*age)*vec2(1.,1.36);
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        varying vec2 st;
        varying float age;
        varying float phase;
        void main(){
          vec2 p=st;
          p.x+=.16*sin(3.5*p.y+phase+age*5.);
          p.y+=.09*sin(4.*p.x-phase);
          float density=exp(-3.8*dot(p,p))*(1.-smoothstep(.65,.99,length(st)));
          float alpha=density*.17*smoothstep(0.,.07,age)*(1.-smoothstep(.24,1.,age));
          gl_FragColor=vec4(.66,.70,.73,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    super(geometry,material);
    this.frustumCulled=false;
    this.previous=new T.Vector3();
    this.slot=0;this.lastTime=null;
  }
  clone(){return new T.Mesh(this.geometry,this.material).copy(this,false);}
  reset(){this.lastTime=null;}
  emit(now,origin){
    const {birth,origin:points}=this.geometry.attributes;
    if(this.lastTime===null||now<this.lastTime||now-this.lastTime>lifetime){
      birth.array.fill(-100);this.next=now;this.slot=0;
      this.previous.copy(origin);this.lastTime=now;birth.needsUpdate=true;
    }
    while(this.next<=now){
      const t=(this.next-this.lastTime)/(now-this.lastTime||1);
      points.setXYZ(this.slot,T.MathUtils.lerp(this.previous.x,origin.x,t),
        T.MathUtils.lerp(this.previous.y,origin.y,t),T.MathUtils.lerp(this.previous.z,origin.z,t));
      birth.setX(this.slot,this.next);
      points.needsUpdate=birth.needsUpdate=true;
      this.next+=spacing;this.slot=(this.slot+1)%count;
    }
    this.material.uniforms.time.value=now;this.previous.copy(origin);this.lastTime=now;
  }
}
