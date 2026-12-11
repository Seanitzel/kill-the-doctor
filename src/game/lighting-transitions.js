// Filter the existing packed depth map on receivers. Each tap interpolates
// comparisons (rather than packed depths), so coverage changes continuously
// as a wall's shadow moves between map texels.
const softSpotShadow = `
#if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
float ktdShadowCoverage(sampler2D map, vec2 texel, vec2 size, float depth) {
  vec2 cell = floor(texel);
  vec2 fraction = fract(texel);
  vec2 offset = vec2(.5);
  float a = texture2DCompare(map, (cell + offset) * size, depth);
  float b = texture2DCompare(map, (cell + offset + vec2(1., 0.)) * size, depth);
  float c = texture2DCompare(map, (cell + offset + vec2(0., 1.)) * size, depth);
  float d = texture2DCompare(map, (cell + offset + vec2(1.)) * size, depth);
  return mix(mix(a, b, fraction.x), mix(c, d, fraction.x), fraction.y);
}

float ktdSoftSpotShadow(sampler2D map, vec2 mapSize, float intensity, float bias, float radius, vec4 coord) {
  vec3 projected = coord.xyz / coord.w;
  projected.z += bias;
  if (coord.w <= 0. || projected.z > 1. || any(lessThan(projected.xy, vec2(0.))) || any(greaterThan(projected.xy, vec2(1.)))) return 1.;
  vec2 invSize = 1. / mapSize;
  vec2 texel = projected.xy * mapSize - .5;
  vec2 a = vec2(.008, .004) * mapSize;
  vec2 b = vec2(-.004, .008) * mapSize;
  float covered = .36 * ktdShadowCoverage(map, texel, invSize, projected.z);
  covered += .16 * ktdShadowCoverage(map, texel + a, invSize, projected.z);
  covered += .16 * ktdShadowCoverage(map, texel - a, invSize, projected.z);
  covered += .16 * ktdShadowCoverage(map, texel + b, invSize, projected.z);
  covered += .16 * ktdShadowCoverage(map, texel - b, invSize, projected.z);
  vec2 edge = min(projected.xy, 1. - projected.xy);
  float insideMap = smoothstep(0., .02, min(edge.x, edge.y));
  return mix(1., covered, intensity * insideMap);
}
#endif
`;

export function softenSpotShadows(shader, lights) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <shadowmap_pars_fragment>',
    '#include <shadowmap_pars_fragment>\n' + softSpotShadow
  );
  return lights.replace('getShadow( spotShadowMap[ i ]', 'ktdSoftSpotShadow( spotShadowMap[ i ]');
}

// The four cells overlap with weights that sum to one. Their light positions
// remain fixed. Interpolating positions would put highlights between fixtures.
export function blendedFixtureSampling(ranks) {
  return `
vec4 ktdFixtureAt(vec2 cell, int rank) {
  ivec2 address = ivec2(clamp(cell, vec2(0.), vec2(127.)));
  return texelFetch(ktdFixtureMap, ivec2(address.x, address.y * ${ranks} + rank), 0);
}

vec4 ktdFixedFixture(int rank) {
  return ktdFixtureAt(floor(ktdFixtureWorld.xz + 64.), rank);
}

void ktdBlendFixtures(int rank, out vec3 sources[4], out vec4 weights) {
  vec2 grid = ktdFixtureWorld.xz + 63.5;
  vec2 cell = floor(grid);
  vec2 t = smoothstep(vec2(0.), vec2(1.), fract(grid));
  weights = vec4((1. - t.x) * (1. - t.y), t.x * (1. - t.y), (1. - t.x) * t.y, t.x * t.y);
  sources[0] = ktdFixtureAt(cell, rank).xyz;
  sources[1] = ktdFixtureAt(cell + vec2(1., 0.), rank).xyz;
  sources[2] = ktdFixtureAt(cell + vec2(0., 1.), rank).xyz;
  sources[3] = ktdFixtureAt(cell + vec2(1.), rank).xyz;
  // Most neighboring samples keep the same fixture. Shade it once.
  if (all(equal(sources[2], sources[3]))) { weights.z += weights.w; weights.w = 0.; }
  if (all(equal(sources[1], sources[3]))) { weights.y += weights.w; weights.w = 0.; }
  if (all(equal(sources[1], sources[2]))) { weights.y += weights.z; weights.z = 0.; }
  if (all(equal(sources[0], sources[3]))) { weights.x += weights.w; weights.w = 0.; }
  if (all(equal(sources[0], sources[2]))) { weights.x += weights.z; weights.z = 0.; }
  if (all(equal(sources[0], sources[1]))) { weights.x += weights.y; weights.y = 0.; }
}
`;
}
