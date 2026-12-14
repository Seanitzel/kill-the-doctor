import {Frustum, Matrix4, Scene, Vector3} from 'three';
import {checkStartupContext,compileForStart,GraphicsStartupError} from './startup.js';

const landingPosition = new Vector3();

// Warm only objects the entrance camera can draw. The first actual render
// still validates the context, including on drivers with a slow shader queue.
export async function prepareGameplayGraphics(engine,task){
 if(engine.compatibility)return;
 const warmup=new Scene(),target=engine.renderer.getRenderTarget();
 engine.scene.updateMatrixWorld(true);
 engine.camera.updateMatrixWorld(true);
 const projection=new Matrix4().multiplyMatrices(engine.camera.projectionMatrix,engine.camera.matrixWorldInverse);
 const view=new Frustum().setFromProjectionMatrix(projection);
 engine.scene.traverseVisible(object=>{
  const renderable=object.isMesh||object.isPoints||object.isLine||object.isSprite;
  if(!renderable||!object.layers.test(engine.camera.layers))return;
  if(object.frustumCulled&&!(object.isSprite?view.intersectsSprite(object):view.intersectsObject(object)))return;
  warmup.add(object.clone(false));
 });
 try{
  if(engine.smoothing)engine.renderer.setRenderTarget(engine.smoothing.sceneTarget);
  await compileForStart(engine.renderer,warmup,engine.camera,task,engine.scene,{optionalWait:650});
 }catch(error){
  if(error instanceof GraphicsStartupError||task.signal.aborted)throw error;
  throw new GraphicsStartupError(error?.message||'The hospital could not prepare graphics.',{cause:error});
 }finally{
  engine.renderer.setRenderTarget(target);
  warmup.clear();
 }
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
