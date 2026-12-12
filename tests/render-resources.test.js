import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Batcher} from '../src/game/assets.js';
import {GameEngine} from '../src/game/engine.js';
import {NearestSamples} from '../src/game/nearest-samples.js';
import {nearestSpawnPoint} from '../src/game/navigation.js';
import {PreviewResources} from '../src/game/preview-resources.js';
import {disposeObjectResources} from '../src/game/resources.js';
import {SteadyLighting} from '../src/game/steady-lighting.js';

test('studio shares vertex data and images but releases only its own WebGL handles', () => {
  const geometry = new T.BoxGeometry(), texture = new T.Texture({width: 10, height: 20});
  geometry.morphAttributes.position = [geometry.attributes.position.clone()];
  geometry.morphTargetsRelative = true;
  const template = new T.Mesh(geometry, new T.MeshStandardMaterial({map:texture}));
  const studio = new PreviewResources();
  const outfit = () => new T.Mesh(geometry, template.material.clone());
  const first = outfit();
  studio.bind(first, template);
  assert.notEqual(first.geometry, geometry);
  assert.equal(first.geometry.attributes.position, geometry.attributes.position);
  assert.equal(first.geometry.morphAttributes.position[0], geometry.morphAttributes.position[0]);
  assert.equal(first.geometry.morphTargetsRelative, true);
  assert.notEqual(first.material.map, texture);
  assert.equal(first.material.map.image, texture.image);
  const released = [];
  for (const resource of [geometry, texture, first.geometry, first.material.map]) {
    resource.addEventListener('dispose', () => released.push(resource));
  }
  const second = outfit();
  studio.bind(second, template);
  assert.equal(second.geometry, first.geometry);
  assert.equal(second.material.map, first.material.map);
  assert.deepEqual(released, []);
  const third = outfit();
  third.material.map = null;
  studio.bind(third, template);
  assert.deepEqual(released, [first.material.map]);
  studio.dispose();
  studio.dispose();
  assert.deepEqual(released, [first.material.map, first.geometry]);
});

test('changing accessories keeps the pooled primitive alive until the studio retires it', () => {
  const studio = new PreviewResources();
  const shared = new T.BoxGeometry();
  shared.userData.sharedPrimitive = true;
  const gear = new T.Mesh(shared);
  studio.bind(gear);
  assert.notEqual(gear.geometry, shared);
  let releases = 0;
  gear.geometry.addEventListener('dispose', () => releases++);
  disposeObjectResources(gear);
  assert.equal(releases, 0);
  const replacement = new T.Mesh(shared);
  studio.bind(replacement);
  assert.equal(replacement.geometry, gear.geometry);
  studio.dispose();
  assert.equal(releases, 1);
});

test('light and face samples match a stable full sort on ties, sparse and repeated queries', () => {
  for (const count of [3, 4, 6]) {
    const nearest = new NearestSamples(count);
    for (let n = 120; n >= 0; n--) {
      nearest.clear();
      const input = Array.from({length:n}, (_,i) => ({distance:(n+i*31)%17}));
      for (const item of input) nearest.add(item, item.distance);
      const expected = input.sort((a,b) => a.distance-b.distance).slice(0,count);
      assert.equal(nearest.count, expected.length);
      for (let i = 0; i <= count; i++) assert.equal(nearest.at(i), expected[i]);
    }
  }
});

test('disposing and reusing a material never stacks lighting callbacks', () => {
  const mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  const wall = mesh.material, compile = wall.onBeforeCompile, key = wall.customProgramCacheKey;
  const field = new SteadyLighting({materials:{wall}}, {fixed:false});
  for (let i = 0; i < 3; i++) {
    field.install(mesh);
    field.install(mesh);
    assert.equal(field.entries.size, 1);
    assert.equal(wall.customProgramCacheKey().split('-hospital-lighting-').length, 2);
    if (i < 2) wall.dispose();
    else field.dispose();
    assert.equal(field.entries.size, 0);
    assert.equal(wall.onBeforeCompile, compile);
    assert.equal(wall.customProgramCacheKey, key);
  }
});

test('batched transforms survive scratch reuse and release temporary matrices', () => {
  const batch = new Batcher(new T.Group()), material = new T.MeshStandardMaterial();
  const transforms = [[1,2,3,4,5,6,.3,.9], [-1,-2,-3,1,1,1,0,0]];
  const handles = transforms.map(args => batch.box(material, ...args));
  const [mesh] = batch.finish();
  assert.equal(batch.buckets.size, 0);
  for (const {index, bucket} of handles) {
    assert.equal(bucket.mesh, mesh);
    assert.equal(bucket.matrices.length, 0);
    const [x,y,z,sx,sy,sz,ry,rz] = transforms[index], original = new T.Object3D();
    original.position.set(x,y,z);
    original.scale.set(sx,sy,sz);
    original.rotation.set(0,ry,rz);
    original.updateMatrix();
    const actual = new T.Matrix4();
    mesh.getMatrixAt(index, actual);
    assert.deepEqual(actual.elements, original.matrix.elements.map(Math.fround));
  }
  assert.deepEqual(batch.finish(), []);
});

test('spawn lookup preserves room constraints, first equal-distance match and empty fallback', () => {
  const layout = {cells:new Map([[1,{x:10,z:11,room:'A'}],[2,{x:12,z:11,room:'B'}]])};
  const center = {x:0,z:0};
  assert.deepEqual(nearestSpawnPoint(layout, center), {x:-3,z:0});
  assert.deepEqual(nearestSpawnPoint(layout, center, {id:'B'}), {x:3,z:0});
  assert.equal(nearestSpawnPoint(layout, center, {id:'other'}), center);
});

test('only reachable seats need occupancy checks and occupied seats still stay unavailable', () => {
  const engine = Object.create(GameEngine.prototype);
  const seats = [{x:0,z:5}, {x:0,z:-2}, {x:0,z:1,security:true}];
  let checks = 0;
  const occupant = {floor:0, get pos(){checks++;return {x:0,z:1};}};
  Object.assign(engine, {hospitals:[{seats}], floor:0, yaw:0, playerPos:{x:0,z:0}, npcs:[occupant]});
  assert.deepEqual(engine.seatInteractions(), []);
  assert.equal(checks, 0);
  seats.push({x:0,z:1}, {x:0,z:2});
  assert.deepEqual(engine.seatInteractions(), [{x:0,z:2,type:'seat',label:'Sit down'}]);
});
