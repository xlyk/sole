import { Vector3, Vector4, Matrix4 } from 'three';
import { smooth, mix } from './motion.js';

// Fractions of screen width measured from the center of the grip.
// Reserve the near field for the board, then sweep toward the next obstacle.
const offset = 0.095, start = 0.242, end = 0.517;
const midY = 0.46;
const heightScale = (x, strength) => 1 + strength * (0.01 + 0.085 * x * x);

export function createLens() {
  // shape = screen direction of travel, horizontal scale, vertical scale, extra angle ahead
  // frame = barrel curvature, optical axis, enclosing frustum half-extents
  const shape = new Vector4(), frame = new Vector4();
  const ahead = new Vector3(), axis = new Vector3(), aim = new Vector3(), up = new Vector3();
  const orient = new Matrix4(), down = new Vector3(0, -1, 0);
  let strength = 1;
  function focus(camera, target, sign, yaw, zoom, look, roll, spin, heel) {
    const aspect = camera.aspect;
    const wide = smooth(aspect, 0.65, 2.1);
    const depth = camera.position.distanceTo(target);
    const base = mix(0.935, 1.49, wide) * Math.min(1.23, 1.52 / depth) / zoom;
    // Widen through a shove so a sideways deck clears the landscape HUD.
    // The deliberate Look up gesture eases back to a centered, level
    // perspective. Automatic Street glances never remove the deck.
    strength = 1 - look;
    const level = Math.max(66, Math.min(96, 72 / aspect)) * Math.PI / 360;
    const slope = mix(base * (1 + wide * (0.39 * spin + 0.14 * heel)), 2 * aspect * Math.tan(level), look);
    const edge = 0.5 + offset * strength;
    const height = 0.5 + (0.5 - midY) * strength;
    const cross = slope / aspect;
    // Open the wider field on the nose side without reflecting the rider.
    // Regular leads to screen left, goofy to screen right. Both the shader
    // and screen() use this same direction for the forward arc.
    shape.set(-sign, slope, cross, strength * (1.532 - Math.atan(edge * slope)));

    // Bound the four corners of the curved image. A single perspective
    // render covers every ray, including outside corners on tall phones.
    const curve = strength * mix(1.04, 0.63, wide);
    const width = slope * (1 + curve * height ** 2);
    const lo = Math.atan((1 - edge) * width);
    const hi = Math.atan(edge * width) + shape.w;
    const extent = Math.tan(0.5 * (hi + lo)) * 1.002;
    frame.set(curve, 0.5 * (hi - lo), extent, cross * (height + 0.01 * strength) * heightScale(extent, strength));

    axis.subVectors(target, camera.position).normalize().lerp(down, look).normalize();
    yaw += strength * mix(0.235, 0.058, wide);
    ahead.set(-sign * Math.cos(yaw), 0, Math.sin(yaw));
    ahead.addScaledVector(axis, -axis.dot(ahead)).normalize();
    up.crossVectors(ahead, axis).multiplyScalar(-sign);
    const angle = mix(frame.y, 1.46, look);
    aim.copy(axis).multiplyScalar(Math.cos(angle)).addScaledVector(ahead, Math.sin(angle));
    orient.lookAt(camera.position, aim.add(camera.position), up);
    camera.quaternion.setFromRotationMatrix(orient);
    camera.rotateZ(roll + sign * Math.PI * 0.5 * look);
    camera.fov = 2 * Math.atan(frame.w) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[0] = 1 / frame.z;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  // Inverse of lensUV. Most contact points lie in the analytic near field.
  // The monotone shoulder is inverted to subpixel accuracy for the nose,
  // path guides, truck markers and off-bolt grip solver.
  function screen(v) {
    const { x: sign, y: slope, z: cross, w: extra } = shape;
    const sx = sign * v.x * frame.z;
    const angle = Math.atan(sx) + frame.y;
    const y = v.y * frame.w / (cross * heightScale(sx, strength));
    let x;
    if (angle < Math.atan(start * slope)) x = Math.tan(angle) / slope;
    else if (angle > Math.atan(end * slope) + extra) x = Math.tan(angle - extra) / slope;
    else {
      let lo = start, hi = end;
      for (let i = 0; i < 20; i++) {
        x = (lo + hi) * 0.5;
        if (Math.atan(x * slope) + extra * smooth(x, start, end) < angle) lo = x;
        else hi = x;
      }
    }
    x /= 1 + frame.x * y * y;
    return v.set(2 * sign * (x - offset * strength), 2 * y + (2 * midY - 1) * strength, v.z);
  }
  return { focus, screen, shape, frame, get strength() { return strength; } };
}

export const lensShader = `
uniform vec4 lensShape, lensFrame;
uniform float lensStrength;
vec2 lensUV(vec2 uv) {
  if (lensShape.x == 0.) return uv;
  float x = (uv.x - .5) * lensShape.x + ${offset} * lensStrength;
  float y = uv.y - mix(.5, ${midY}, lensStrength);
  x *= 1. + lensFrame.x * y*y;
  float angle = atan(x * lensShape.y) + lensShape.w * smoothstep(${start}, ${end}, x);
  float sx = tan(angle - lensFrame.y);
  float sy = y * lensShape.z * (1. + lensStrength * (.01 + .085 * sx*sx));
  return .5 + .5 * vec2(lensShape.x * sx, sy) / lensFrame.zw;
}
`;
