import * as T from 'three';

// Rounded trainer profile with a raised heel and a tapered toe, fitted in the
// same foot-bone space as the actor's regular shoes.
function trainerGeometry(profile) {
  const positions = [], indices = [], segments = 32;
  for (const [height, width, heel, toe] of profile) {
    for (let i = 0; i < segments; i++) {
      const angle = i * Math.PI * 2 / segments;
      const forward = Math.sin(angle);
      const z = (toe + heel) / 2 + forward * (toe - heel) / 2;
      const x = width * Math.cos(angle) * (forward > .25 ? 1 : .92);
      positions.push(x, height, z);
    }
  }
  for (let ring = 1; ring < profile.length; ring++) {
    for (let i = 0; i < segments; i++) {
      const a = (ring - 1) * segments + i, b = (ring - 1) * segments + (i + 1) % segments;
      indices.push(a, a + segments, b, b, a + segments, b + segments);
    }
  }
  for (let i = 1; i < segments - 1; i++) {
    const top = (profile.length - 1) * segments;
    indices.push(0, i, i + 1, top, top + i + 1, top + i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addLightwear(group) {
  const rubber = new T.MeshStandardMaterial({color:'#1a1e22', roughness:.94});
  const midsole = new T.MeshStandardMaterial({color:'#747d81', roughness:.87});
  const upper = new T.MeshStandardMaterial({color:'#303b45', roughness:.87});
  const laces = new T.MeshStandardMaterial({color:'#8c999b', roughness:.91});
  for (const [name, material, profile] of [
    ['Rubber outsole', rubber, [[-.087,.054,-.067,.177],[-.080,.061,-.073,.185],[-.072,.062,-.073,.185]]],
    ['Cushioned midsole', midsole, [[-.073,.061,-.071,.182],[-.056,.059,-.071,.180],[-.049,.055,-.067,.176]]],
    ['Tapered textile upper', upper, [[-.052,.054,-.066,.174],[-.025,.053,-.065,.172],[-.002,.045,-.057,.153],[.025,.038,-.046,.079],[.050,.032,-.039,.032]]],
  ]) {
    const mesh = new T.Mesh(trainerGeometry(profile), material);
    mesh.name = name;
    group.add(mesh);
  }
  for (let index = 0; index < 4; index++) {
    const z = .039 + index * .020, y = .044 - index * .007;
    const bow = new T.QuadraticBezierCurve3(
      new T.Vector3(-.029, y-.010, z),
      new T.Vector3(0, y+.009, z+.004),
      new T.Vector3(.029, y-.010, z+.006)
    );
    group.add(new T.Mesh(new T.TubeGeometry(bow, 6, .002, 5, false), laces));
  }
}
