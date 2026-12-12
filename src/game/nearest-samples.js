// A small, stable top-k selection. Reuse the same storage for every query.
// Equal distances keep the source order, including ties at the last slot.
export class NearestSamples {
  constructor(limit) {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError('Expected a positive sample count');
    this.values = new Array(limit);
    this.distances = new Float64Array(limit);
    this.count = 0;
  }

  clear() {
    for (let i = 0; i < this.count; i++) this.values[i] = undefined;
    this.count = 0;
  }

  add(value, distance) {
    const {values, distances, count} = this;
    const last = values.length - 1;
    if (count > last && distance >= distances[last]) return;
    let i = Math.min(count, last);
    while (i > 0 && distance < distances[i - 1]) {
      values[i] = values[i - 1];
      distances[i] = distances[i - 1];
      i--;
    }
    values[i] = value;
    distances[i] = distance;
    if (count <= last) this.count++;
  }

  at(index) {
    return index < this.count ? this.values[index] : undefined;
  }
}
