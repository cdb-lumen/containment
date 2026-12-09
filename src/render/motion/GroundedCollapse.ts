import * as T from 'three';

/** Freeze the rendered pose, then roll its exact lower silhouette onto the deck.
 * For a roll around Z, only local X/Y enter the height of a vertex. The lower
 * convex hull gives that minimum at every angle without walking the skin again.
 */
export function groundedCollapse(root: T.Group, body: T.Group, roll = true): (age: number) => void {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const pivot = body.getWorldPosition(new T.Vector3()).applyMatrix4(inverse);
  const points: T.Vector2[] = [];
  const point = new T.Vector3();
  const transform = new T.Matrix4();
  body.traverseVisible(node => {
    if (!(node instanceof T.SkinnedMesh)) return;
    transform.multiplyMatrices(inverse, node.matrixWorld);
    for (let i = 0; i < node.geometry.getAttribute('position').count; i++) {
      node.getVertexPosition(i, point).applyMatrix4(transform).sub(pivot);
      points.push(new T.Vector2(point.x, point.y));
    }
  });
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const hull: T.Vector2[] = [];
  for (const p of points) {
    if (hull.length && p.x === hull[hull.length - 1].x) continue;
    while (hull.length > 1) {
      const a = hull[hull.length - 2], b = hull[hull.length - 1];
      if ((b.x-a.x)*(p.y-a.y) > (b.y-a.y)*(p.x-a.x)) break;
      hull.pop();
    }
    hull.push(p);
  }
  const inParent = new T.Matrix4().multiplyMatrices(inverse, body.parent!.matrixWorld).invert();
  const orientation = new T.Quaternion(), scale = new T.Vector3();
  transform.multiplyMatrices(inverse, body.matrixWorld).decompose(point, orientation, scale);
  const spin = new T.Quaternion(), axis = new T.Vector3(0, 0, 1);
  let lastAngle = -1;
  return age => {
    const angle = !roll ? 0 : T.MathUtils.smoothstep(age, 0, .48) * Math.PI / 2;
    if (angle === lastAngle || !hull.length) return;
    lastAngle = angle;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    let floor = Infinity;
    for (const p of hull) floor = Math.min(floor, p.x*sin + p.y*cos);
    pivot.y = -floor;
    spin.setFromAxisAngle(axis, angle).multiply(orientation);
    transform.compose(pivot, spin, scale).premultiply(inParent)
      .decompose(body.position, body.quaternion, body.scale);
  };
}
