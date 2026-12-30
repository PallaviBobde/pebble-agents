/** The shapes every character is put together from. Lengths are in figure units: a body is about 3.3 tall. */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Vec = [number, number, number];
const { PI, sin, cos, sqrt, max } = Math;
const vec = (p: Vec) => new THREE.Vector3(...p);

/** Lighter above zero, darker below. */
export function shade(color: string, by: number): string {
  return `#${new THREE.Color(color).lerp(new THREE.Color(by > 0 ? "#fff" : "#000"), Math.abs(by)).getHexString()}`;
}

/** An egg to paint on: where it is and how far it reaches each way. */
export interface Surface {
  at: Vec;
  size: Vec;
}

/** The point on the front of a surface at `x`, `y` from its middle. */
export function onto({ at, size }: Surface, x: number, y: number, lift = 1): Vec {
  const z = size[2] * sqrt(max(0, 1 - (x / size[0]) ** 2 - (y / size[1]) ** 2));
  return [at[0] + x * lift, at[1] + y * lift, at[2] + z * lift];
}

export const egg = (x: number, y = x, z = x) => {
  // Small things need fewer sides to look round.
  const sides = Math.max(x, y, z) > 0.5 ? 36 : 18;
  return new THREE.SphereGeometry(1, sides, sides * 0.7).scale(x, y, z);
};
export const pill = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 6, 16);
export const ring = (r: number, thick: number, arc = PI * 2) => new THREE.TorusGeometry(r, thick, 10, 44, arc);
export const rod = (top: number, bottom: number, h: number) => new THREE.CylinderGeometry(top, bottom, h, 22);
export const slab = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** The top of an egg, for hats. `down` is how far round it comes, in radians. */
export const dome = (x: number, y: number, z: number, down: number) =>
  new THREE.SphereGeometry(1, 36, 18, 0, PI * 2, 0, down).scale(x, y, z);
export const turned = (points: [number, number][]) =>
  new THREE.LatheGeometry(new THREE.SplineCurve(points.map((p) => new THREE.Vector2(...p))).getPoints(24), 44);

/** A tube through some points, thinner or thicker along the way. */
export function tube(points: Vec[], radius: number | ((along: number) => number), steps = 28): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3(points.map(vec));
  const geometry = new THREE.TubeGeometry(path, steps, 1, 14);
  const position = geometry.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const along = Math.floor(i / 15) / steps;
    const middle = path.getPointAt(along);
    p.fromBufferAttribute(position, i)
      .sub(middle)
      .multiplyScalar(typeof radius === "number" ? radius : radius(along))
      .add(middle);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  return geometry;
}

/** A rounded triangle with some thickness. */
export function pointed(w: number, h: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0);
  shape.quadraticCurveTo(-w * 0.85, h * 0.7, -w * 0.22, h * 0.94);
  shape.quadraticCurveTo(0, h * 1.03, w * 0.22, h * 0.94);
  shape.quadraticCurveTo(w * 0.85, h * 0.7, w, 0);
  shape.closePath();
  return welded(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelSize: 0.09,
      bevelThickness: 0.1,
      bevelSegments: 5,
      curveSegments: 14,
    }),
  );
}

/** A flat oval of paint, wrapped onto a surface. */
export function spot(on: Surface, x: number, y: number, rx: number, ry: number, lift: number, turn = 0) {
  const geometry = new THREE.RingGeometry(0.0001, 1, 44, 8);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const [a, b] = [position.getX(i) * rx, position.getY(i) * ry];
    position.setXYZ(i, ...onto(on, x + a * cos(turn) - b * sin(turn), y + a * sin(turn) + b * cos(turn), lift));
  }
  return geometry;
}

const gradient = new THREE.DataTexture(new Uint8Array([158, 158, 255, 255, 255]), 5, 1, THREE.RedFormat);
gradient.needsUpdate = true;
/** Two tones of light, like a drawing. */
const TOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient });
const FLAT = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
/** How thick the line round everything is, in figure units. */
export const line = { value: 0.034 };
const LINE = new THREE.MeshBasicMaterial({ color: "#2a2040", side: THREE.BackSide });
LINE.onBeforeCompile = (shader) => {
  shader.uniforms.thick = line;
  shader.vertexShader = `uniform float thick;\n${shader.vertexShader}`.replace(
    "#include <begin_vertex>",
    "#include <begin_vertex>\ntransformed += normal * thick;",
  );
};

/** A part of a body that moves as one. Its shapes are merged, so it is drawn in three strokes at most. */
export class Part {
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly flat: THREE.BufferGeometry[] = [];

  /** Something round, with an outline. */
  add(geometry: THREE.BufferGeometry, color: string, at: Vec = [0, 0, 0], turn: Vec = [0, 0, 0]): this {
    this.solid.push(tinted(welded(geometry), color, at, turn));
    return this;
  }

  /** Paint: one plain colour, no outline. */
  paint(geometry: THREE.BufferGeometry, color: string, at: Vec = [0, 0, 0], turn: Vec = [0, 0, 0]): this {
    geometry.deleteAttribute("uv");
    this.flat.push(tinted(geometry, color, at, turn));
    return this;
  }

  build(at: Vec = [0, 0, 0]): THREE.Group {
    const group = new THREE.Group();
    group.position.set(...at);
    if (this.solid.length) {
      const geometry = mergeGeometries(this.solid);
      group.add(new THREE.Mesh(geometry, LINE), new THREE.Mesh(geometry, TOON));
    }
    if (this.flat.length) group.add(new THREE.Mesh(mergeGeometries(this.flat), FLAT));
    return group;
  }
}

/** One skin without seams, so the outline has no gaps. */
function welded(geometry: THREE.BufferGeometry) {
  geometry.deleteAttribute("uv");
  geometry.deleteAttribute("normal");
  const whole = mergeVertices(geometry, 0.002);
  whole.computeVertexNormals();
  return whole;
}

function tinted(geometry: THREE.BufferGeometry, color: string, at: Vec, turn: Vec) {
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at));
  const { r, g, b } = new THREE.Color(color);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  return geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}
