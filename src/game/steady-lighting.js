import * as T from 'three';
import {NearestSamples} from './nearest-samples.js';
import {key, tileAt} from './layout.js';
import {blendedFixtureSampling, softenSpotShadows} from './lighting-transitions.js';

const pointSlot = 'pointLight = pointLights[ i ];';
const spotSlot = 'spotLight = spotLights[ i ];';
const directLight = /RE_Direct\([^;]+;/;

function blendSlot(body, slot, rank, prepare, apply) {
  const start = body.indexOf(slot) + slot.length;
  const end = body.indexOf('\n\t}\n\t#pragma unroll_loop_end', start);
  return body.slice(0, start) + `
    #if ${rank}
    {
    bool blend = ktdSteady > .5;
    vec3 sources[4];
    vec4 weights = vec4(1., 0., 0., 0.);
    if (blend) ktdBlendFixtures(UNROLLED_LOOP_INDEX, sources, weights);
    ${prepare}
    for (int sampleIndex = 0; sampleIndex < (blend ? 4 : 1); sampleIndex++) {
      float weight = weights[sampleIndex];
      if (weight == 0.) continue;
      if (blend) {
        vec3 source = (viewMatrix * vec4(sources[sampleIndex], 1.)).xyz;
        ${apply}
      }
    #endif
  ` + body.slice(start, end).replace(directLight, call => `
    #if ${rank}
    directLight.color *= weight;
    if (blend) directLight.color *= ktdFlickerAt(sources[sampleIndex]);
    #endif
    ${call}
  `) + `
    #if ${rank}
    }
    }
    #endif
  ` + body.slice(end);
}

function fixedFixtureLights(lights, ranks, {blendPoints, softShadows, architectural, floor}) {
  const pointStart = lights.indexOf('#if ( NUM_POINT_LIGHTS');
  const spotStart = lights.indexOf('#if ( NUM_SPOT_LIGHTS');
  const dirStart = lights.indexOf('#if ( NUM_DIR_LIGHTS');
  let points = lights.slice(pointStart, spotStart);
  let spots = lights.slice(spotStart, dirStart);
  if (blendPoints) {
    points = blendSlot(points, pointSlot, `UNROLLED_LOOP_INDEX < ${ranks}`,
      'if (blend) pointLight.color *= ktdFixtureBudget;', 'pointLight.position = source;');
  } else {
    points = points.replace(pointSlot, `${pointSlot}
      if (ktdSteady > .5 && UNROLLED_LOOP_INDEX < ${ranks}) {
        pointLight.position = (viewMatrix * vec4(ktdFixedFixture(UNROLLED_LOOP_INDEX).xyz, 1.)).xyz;
        pointLight.color *= ktdFixtureBudget * ktdFlickerAt(ktdFixedFixture(UNROLLED_LOOP_INDEX).xyz);
      }
    `);
  }
  if (floor) {
    points = points.replace(directLight, call => `{
      vec3 prior = reflectedLight.directSpecular;
      ${call}
      float strength = 0.;
      if (ktdSteady > .5 && UNROLLED_LOOP_INDEX < ${ranks}) {
        vec4 fixture = ktdFixedFixture(UNROLLED_LOOP_INDEX);
        float distanceToPanel = length(fixture.xz - ktdFixtureWorld.xz);
        strength = .48 * fixture.w * (1. - smoothstep(.8, 2.9, distanceToPanel));
      }
      reflectedLight.directSpecular = mix(prior, reflectedLight.directSpecular, strength);
    }`);
    // Only the physical panels and the torch contribute floor highlights.
    spots = spots.replace(directLight, call => `{
      vec3 prior = reflectedLight.directSpecular;
      ${call}
      reflectedLight.directSpecular = mix(prior, reflectedLight.directSpecular, UNROLLED_LOOP_INDEX == 0 ? 0. : .32);
    }`);
  } else if (architectural) {
    points = points.replace(directLight, call => `{
      vec3 prior = reflectedLight.directSpecular;
      ${call}
      if (distance(pointLight.position, (viewMatrix * vec4(ktdAvatarFill, 1.)).xyz) < .001)
        reflectedLight.directSpecular = prior;
    }`);
  }

  spots = spots
    .replace('SpotLight spotLight;', 'SpotLight spotLight; bool ktdShadowMatch;')
    .replace(spotSlot, `${spotSlot} ktdShadowMatch = true;`)
    .replace('( directLight.visible && receiveShadow )', '( directLight.visible && receiveShadow && ktdShadowMatch )');
  const fixSpot = `
    ktdShadowMatch = distance(source, livePosition) < .1;
    spotLight.position = source;
    spotLight.direction = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
  `;
  if (softShadows) {
    spots = blendSlot(spots, `${spotSlot} ktdShadowMatch = true;`, 'UNROLLED_LOOP_INDEX == 0', `
      vec3 livePosition = spotLight.position;
      if (blend) spotLight.color *= ktdSpotBudget;
    `, fixSpot);
  } else {
    spots = spots.replace(`${spotSlot} ktdShadowMatch = true;`, `${spotSlot}
      ktdShadowMatch = true;
      if (ktdSteady > .5 && UNROLLED_LOOP_INDEX == 0) {
        vec3 livePosition = spotLight.position;
        vec3 source = (viewMatrix * vec4(ktdFixedFixture(0).xyz, 1.)).xyz;
        spotLight.color *= ktdSpotBudget * ktdFlickerAt(ktdFixedFixture(0).xyz);
        ${fixSpot}
      }
    `);
  }
  return lights.slice(0, pointStart) + points + spots + lights.slice(dirStart);
}

function installFixtureSampling(shader, field, architectural) {
  Object.assign(shader.uniforms, field.uniforms);
  shader.vertexShader = 'varying vec3 ktdFixtureWorld;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec4 ktdFixtureVertex = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
    ktdFixtureVertex = instanceMatrix * ktdFixtureVertex;
    #endif
    ktdFixtureWorld = (modelMatrix * ktdFixtureVertex).xyz;
  `);
  shader.fragmentShader = `
    varying vec3 ktdFixtureWorld;
    uniform float ktdSteady;
    uniform float ktdFixtureBudget;
    uniform float ktdSpotBudget;
    uniform sampler2D ktdFixtureMap;
    uniform vec3 ktdFlickerFixture;
    uniform float ktdFlickerLevel;
    float ktdFlickerAt(vec3 fixture) {
      return distance(fixture, ktdFlickerFixture) < .2 ? ktdFlickerLevel : 1.;
    }
    ${blendedFixtureSampling(field.ranks)}
  ` + shader.fragmentShader;
  if (architectural) {
    shader.uniforms.ktdAvatarFill = {value: field.e.rim.position};
    shader.fragmentShader = 'uniform vec3 ktdAvatarFill;\n' + shader.fragmentShader;
  }
}

// Steady fixtures keep their existing power and falloff at their world positions.
// Hospital surfaces blend light across cells and filter the existing wall shadows.
export class SteadyLighting {
 constructor(e, {fixed}) {
  this.e = e;
  this.fixed = fixed;
  this.entries = new Map();
  this.maps = [];
  // Borrowed materials can reuse their compiled programs on a later mission.
  // Keep the floor texture binding live across hospital rebuilds.
  this.uniforms = e.fixtureUniforms ??= {
   ktdSteady: {value: 0},
   ktdFixtureBudget: {value: e.mobile ? .5 : .4},
   ktdSpotBudget: {value: .15},
   ktdFixtureMap: {value: null},
   ktdFlickerFixture: {value: new T.Vector3()},
   ktdFlickerLevel: {value: 1},
  };
  this.ranks = e.localLights?.length || 6;
  this.size = 128;
  this.min = -64;
  const {wall, lowerWall, ceiling, glass, hallGlass, hallFrost, floral, floralHeader, floor} = e.materials;
  this.blendedSurfaces = new Set([wall, lowerWall, ceiling, glass, hallGlass, hallFrost, floral, floralHeader]);
  this.shadowSurfaces = new Set([...this.blendedSurfaces, floor]);
  if (!fixed) return;
  for(const [floor,hospital] of e.hospitals.entries()){
   const layout=e.levels[floor];
   const roomAt=(x,z)=>{const tile=tileAt(x,z);return layout.cells.get(key(tile.x,tile.z))?.room;};
   const fixtures=hospital.fixtures.map(point=>({point,room:roomAt(point.x,point.z)}));
   const near = new NearestSamples(this.ranks);
   const data=new Float32Array(this.size*this.size*this.ranks*4);
   for(let z=0;z<this.size;z++)for(let x=0;x<this.size;x++){
    const wx=this.min+x+.5,wz=this.min+z+.5,room=roomAt(wx,wz);
    near.clear();
    for (const fixture of fixtures) {
     const {point} = fixture;
     near.add(fixture, (point.x - wx) ** 2 + (point.z - wz) ** 2);
    }
    for(let rank=0;rank<this.ranks;rank++){
     const fixture=near.at(rank)||near.at(0),point=fixture?.point;
     const i=((z*this.ranks+rank)*this.size+x)*4;
     data[i]=point?.x??0;data[i+1]=point?.y??3;data[i+2]=point?.z??0;
     data[i+3]=fixture&&room===fixture.room?1:0;
    }
   }
   const map=new T.DataTexture(data,this.size,this.size*this.ranks,T.RGBAFormat,T.FloatType);
   map.needsUpdate=true;
   this.maps.push(map);
  }
 }

 install(root) {
  root?.traverse(object => {
   if (!object.isMesh) return;
   for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
    if (!material?.isMeshStandardMaterial || material.userData.sharedSkinExposure || this.entries.has(material)) continue;
    const softShadows = this.shadowSurfaces.has(material);
    if (!this.fixed && !softShadows) continue;
    const blendPoints = this.blendedSurfaces.has(material) || !!material.userData.blendFixtureLighting;
    const floor = !!material.userData.fixtureReflections;
    const architectural = !!material.userData.architecturalFinish && !floor;
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey;
    // The default key reads onBeforeCompile. Capture it before replacing that
    // hook so the latex skin and architectural shaders keep distinct programs.
    const originalKey = key === T.Material.prototype.customProgramCacheKey ? key.call(material) : null;
    // Disposed materials can be uploaded again. Restore both hooks before
    // dropping the entry so a later install cannot nest shader patches.
    const retire = () => {
     material.removeEventListener('dispose', retire);
     material.onBeforeCompile = compile;
     material.customProgramCacheKey = key;
     material.needsUpdate = true;
     this.entries.delete(material);
    };
    this.entries.set(material, retire);
    material.addEventListener('dispose', retire);
    material.onBeforeCompile = (shader, renderer) => {
     compile.call(material, shader, renderer);
     let lights = T.ShaderChunk.lights_fragment_begin;
     if (this.fixed) {
      installFixtureSampling(shader, this, architectural);
      lights = fixedFixtureLights(lights, this.ranks, {blendPoints, softShadows, architectural, floor});
     }
     if (softShadows) lights = softenSpotShadows(shader, lights);
     shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lights);
    };
    material.customProgramCacheKey = () => (originalKey ?? key.call(material)) +
      `-hospital-lighting-${this.fixed ? this.ranks : 'dynamic'}-${+softShadows}${+blendPoints}${+architectural}${+floor}`;
    material.needsUpdate = true;
   }
  });
 }

 update(enabled, floor, flickerFixture, flickerLevel = 1) {
  this.uniforms.ktdFlickerLevel.value = flickerFixture ? flickerLevel : 1;
  if (flickerFixture) this.uniforms.ktdFlickerFixture.value.copy(flickerFixture);
  this.uniforms.ktdSteady.value = enabled && this.fixed ? 1 : 0;
  this.uniforms.ktdFixtureMap.value = this.maps[floor] || this.maps[0] || null;
 }

 dispose() {
  for (const retire of this.entries.values()) retire();
  for (const map of this.maps) map.dispose();
  this.maps = [];
  this.update(false, 0);
 }
}
