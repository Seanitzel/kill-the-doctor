import {Scene, Vector3} from 'three';
const landingPosition = new Vector3();
import {checkStartupContext,compileForStart,GraphicsStartupError} from './startup.js';

// Phones warm a bounded set of visible materials under each light layout.
// Indoor floors have a different light count from the entrance, even with the
// same materials. Preparing that variant here avoids compiling it on arrival.
export async function prepareGameplayGraphics(engine,task){
 const firstFrameOnly=engine.mobile||engine.compatibility;
 const warmup=new Scene(),visibility=engine.hospitals.map(h=>h.group.visible),target=engine.renderer.getRenderTarget(),seen=new Set();
 engine.scene.updateMatrixWorld(true);
 engine.scene[firstFrameOnly?'traverseVisible':'traverse'](object=>{if(object.isMesh||object.isPoints||object.isLine||object.isSprite)warmup.add(object.clone(false));});
 try{
  if(engine.smoothing)engine.renderer.setRenderTarget(engine.smoothing.sceneTarget);
  for(let floor=0;floor<engine.hospitals.length;floor++){
   engine.hospitals.forEach((h,i)=>h.group.visible=i===floor);
   const lights=[];engine.scene.traverseVisible(o=>{if(o.isLight)lights.push(o.type+':'+!!o.castShadow);});const signature=lights.sort().join('|');
   if(seen.has(signature))continue;seen.add(signature);
   await task.stage('Preparing lights and floor changes',.90+seen.size*.01,'Keeping flashlight and lift controls responsive');
   await compileForStart(engine.renderer,warmup,engine.camera,task,engine.scene);
  }
  const finishes=[engine.materials.floor?.map,engine.materials.ceiling?.map,engine.materials.floral?.map].filter(Boolean);
  for(const texture of finishes){task.check();engine.renderer.initTexture?.(texture);}
 }catch(error){
  if(error instanceof GraphicsStartupError||task.signal.aborted)throw error;
  throw new GraphicsStartupError(error?.message||'The hospital could not prepare graphics.',{cause:error});
 }finally{engine.hospitals.forEach((h,i)=>h.group.visible=visibility[i]);engine.renderer.setRenderTarget(target);warmup.clear();}
}

export function drawFirstGameplayFrame(engine){
 checkStartupContext(engine.renderer);
 try{engine.renderScene();}
 catch(error){throw new GraphicsStartupError('The hospital could not draw its first frame.',{cause:error});}
 checkStartupContext(engine.renderer);
 const gl=engine.renderer.getContext?.();
 if(!gl?.getError)return;
 // Some drivers report an unusable framebuffer without losing the context.
 for(let i=0;i<8;i++){
  const code=gl.getError();
  if(code===gl.NO_ERROR)return;
  if(code===gl.OUT_OF_MEMORY||code===gl.INVALID_FRAMEBUFFER_OPERATION){
   throw new GraphicsStartupError('The graphics driver could not draw the hospital.');
  }
 }
}

// Upload the landing's finishes and door signs during the stair walk. Keep
// the destination floor hidden and avoid warming its distant rooms.
export function warmStairLanding(engine) {
  const trip = engine.stairTravel;
  if (!trip || !engine.renderer.initTexture) return;
  if (!trip.landingTextures) {
    const hospital = engine.hospitals[trip.destination];
    const door = engine.levels[trip.destination].stairDoor;
    if(!door)return;
    const textures = new Set([
      engine.materials.floor.map, engine.materials.ceiling.map, engine.materials.wall.map,
    ].filter(Boolean));
    hospital.group.traverse(object => {
      if (!object.isMesh || object.isInstancedMesh || textures.size >= 18) return;
      const {x, z} = object.getWorldPosition(landingPosition);
      if (Math.hypot(x - door.x, z - door.z) > 8) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material?.map?.isCanvasTexture) textures.add(material.map);
      }
    });
    trip.landingTextures = textures.values();
  }
  const texture = trip.landingTextures.next();
  if (!texture.done) engine.renderer.initTexture(texture.value);
}
