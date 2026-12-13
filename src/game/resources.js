// Dispose owned scene resources once, preserving the small shared primitive pool.
export function disposeObjectResources(root, {textures = false} = {}) {
  const geometries=new Set(),materials=new Set(),maps=new Set(),skeletons=new Set();
  root?.traverse(o=>{
    if(o.isInstancedMesh)o.dispose();
    if(o.skeleton)skeletons.add(o.skeleton);
    if(o.geometry&&!o.geometry.userData.sharedPrimitive)geometries.add(o.geometry);
    for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){materials.add(m);if(textures)for(const value of Object.values(m))if(value?.isTexture)maps.add(value);}
    o.shadow?.dispose();
  });
  for(const skeleton of skeletons)skeleton.dispose();
  for(const geometry of geometries)geometry.dispose();
  for(const mat of materials)mat.dispose();
  for(const map of maps)map.dispose();
}

// Three can reupload these buffers and canvas textures when the floor is visited
// again. Keep the scene objects and their state, including doors and props.
export function* hiddenFloorResources(group, scene) {
  const geometries = new Set(), textures = new Set();
  const seenMaterials = new Set();
  const visit = (object, collect) => {
    const geometry = object.geometry;
    if (geometry && !geometry.userData.sharedPrimitive) geometries[collect](geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material || seenMaterials.has(material)) continue;
      seenMaterials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isCanvasTexture) textures[collect](value);
      }
    }
  };

  group.traverse(object => visit(object, 'add'));
  seenMaterials.clear();
  // This includes the stair enclosures that remain visible across floor levels.
  scene.traverseVisible(object => visit(object, 'delete'));
  textures.delete(scene.background);
  textures.delete(scene.environment);
  yield* geometries;
  yield* textures;
}

export function releaseHiddenFloorGraphics(group, scene) {
  for (const resource of hiddenFloorResources(group, scene)) resource.dispose();
}
