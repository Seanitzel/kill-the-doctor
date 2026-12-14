// A sign or relief that uses its own printed color for emission needs only
// one texture sample. Both terms then use the same mip level and UVs.
export function emitSurfaceColor(material){
  const beforeCompile=material.onBeforeCompile;
  material.emissiveMap=null;
  material.onBeforeCompile=function(shader,renderer){
    beforeCompile.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #ifdef USE_MAP
        totalEmissiveRadiance *= sampledDiffuseColor.rgb;
      #endif
    `);
  };
  const programKey=beforeCompile.toString();
  material.customProgramCacheKey=()=>programKey+'-surface-emission';
  return material;
}
