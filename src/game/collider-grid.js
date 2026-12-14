const CELL = 3;
const key = (x,z) => x*65536+z;
const grids = new WeakMap();
const EMPTY = [];

// Store static bounds in nearby cells. Hinges and moving props are tested at
// their current position, independently of the cell they were built in.
export function nearbyColliders(colliders,x,z,radius){
  return collidersInBounds(colliders,x-radius,z-radius,x+radius,z+radius);
}

export function collidersInBounds(colliders,minX,minZ,maxX,maxZ){
  let grid=grids.get(colliders);
  if(!grid||grid.count!==colliders.length||grid.first!==colliders[0]||grid.last!==colliders.at(-1)){
    grid={count:colliders.length,first:colliders[0],last:colliders.at(-1),buckets:new Map(),moving:[]};
    for(const collider of colliders){
      if(collider.object||collider.dynamic){
        grid.moving.push(collider);
        continue;
      }
      for(let ix=Math.floor(collider.minX/CELL);ix<=Math.floor(collider.maxX/CELL);ix++){
        for(let iz=Math.floor(collider.minZ/CELL);iz<=Math.floor(collider.maxZ/CELL);iz++){
          const id=key(ix,iz);
          if(!grid.buckets.has(id))grid.buckets.set(id,[]);
          grid.buckets.get(id).push(collider);
        }
      }
    }
    grids.set(colliders,grid);
  }
  const left=Math.floor(minX/CELL),right=Math.floor(maxX/CELL);
  const near=Math.floor(minZ/CELL),far=Math.floor(maxZ/CELL);
  if(left===right&&near===far)return grid.moving.concat(grid.buckets.get(key(left,near))||EMPTY);
  const candidates=new Set(grid.moving);
  for(let ix=left;ix<=right;ix++){
    for(let iz=near;iz<=far;iz++){
      for(const collider of grid.buckets.get(key(ix,iz))||EMPTY)candidates.add(collider);
    }
  }
  return candidates;
}
