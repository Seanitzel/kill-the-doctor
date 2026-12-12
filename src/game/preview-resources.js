import {BufferGeometry} from 'three';

// Each WebGL renderer registers cleanup callbacks on the geometry and texture
// objects it sees. Give the short-lived studio its own handles, while sharing
// the immutable vertex arrays, morph data and images with the game.
function geometryView(source) {
  const view = new BufferGeometry();
  // Accessories release their own geometry during a refit. The pooled views
  // belong to the studio and can still be used by the next accessory.
  if (source.userData.sharedPrimitive) view.userData.sharedPrimitive = true;
  view.setIndex(source.index);
  view.attributes = {...source.attributes};
  view.morphAttributes = {...source.morphAttributes};
  view.morphTargetsRelative = source.morphTargetsRelative;
  view.groups = source.groups.slice();
  view.setDrawRange(source.drawRange.start, source.drawRange.count);
  view.boundingBox = source.boundingBox?.clone() ?? null;
  view.boundingSphere = source.boundingSphere?.clone() ?? null;
  return view;
}

export class PreviewResources {
  views = new Map();

  // Called once per freshly fitted model. Materials are local to the avatar.
  bind(root, template) {
    const shared = new Set(), seenMaterials = new Set(), next = new Map();
    template?.traverse(o => { if (o.geometry) shared.add(o.geometry); });
    const borrow = source => {
      if (!next.has(source)) {
        const view = this.views.get(source) ??
          (source.isTexture ? source.clone() : geometryView(source));
        next.set(source, view);
      }
      return next.get(source);
    };

    root.traverse(o => {
      if (!o.isMesh) return;
      if (o.geometry.userData.sharedPrimitive || shared.has(o.geometry)) {
        o.geometry = borrow(o.geometry);
      }
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!mat || seenMaterials.has(mat)) continue;
        seenMaterials.add(mat);
        for (const [slot, value] of Object.entries(mat)) {
          // The avatar already disposes its own decals.
          if (slot === 'map' && o.userData.appearanceOwnedTexture) continue;
          if (value?.isTexture) mat[slot] = borrow(value);
        }
      }
    });
    // A colour change may keep the rig but replace its maps.
    for (const [source, view] of this.views) if (!next.has(source)) view.dispose();
    this.views = next;
  }

  dispose() {
    for (const view of this.views.values()) view.dispose();
    this.views.clear();
  }
}
