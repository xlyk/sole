import { atmosphere } from './weather.js';
import { scatter } from './scatter.js';
import * as T from 'three';
import { createPark } from './park.js';
import { lightRig, softShadow } from './light.js';
import { pavement } from './pavement.js';
// Complete the rider's moving silhouette without placing a head mesh in front of the eyes.
export function shadowBody(root, shirt) {
  const m = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  function capsule(r, h) {
    const a = new T.Mesh(new T.CapsuleGeometry(r, h, 6, 14), m);
    a.castShadow = true;
    root.add(a);
    return a;
  }
  const body = capsule(0.167, 0.287),
    head = capsule(0.102, 0.057),
    shoulders = capsule(0.086, 0.33),
    neck = capsule(0.069, 0.125);
  // Match the centerline and taper of the jersey. Anchor the upper
  // body to the same pose as the fabric when the rider tucks or leans.
  body.scale.set(1.01, 0.84, 0.75);
  body.material = m.clone();
  body.material.shadowSide = T.DoubleSide;
  const chestPitch = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.atan(0.205));
  const across = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2);
  const hands = [-1, 1].map((side) => {
    const upper = capsule(0.065, 0.206),
      forearm = capsule(0.046, 0.198),
      palm = capsule(0.033, 0.091);
    palm.scale.x = 1.25;
    palm.scale.z = 0.71;
    return { side, upper, forearm, palm, thumb: capsule(0.016, 0.05) };
  });
  const yAxis = new T.Vector3(0, 1, 0),
    axis = new T.Vector3();
  function bone(obj, a, b) {
    obj.position.lerpVectors(a, b, 0.5);
    obj.quaternion.setFromUnitVectors(yAxis, axis.subVectors(b, a).normalize());
  }
  const shoulder = new T.Vector3(),
    elbow = new T.Vector3(),
    wrist = new T.Vector3(),
    end = new T.Vector3();
  return ({ hipY, lean, arc, dip, impact }) => {
    const d = dip + impact * 0.77;
    const pose = shirt.quaternion;
    body.position.set(0, 0.193, -0.039).applyQuaternion(pose).add(shirt.position);
    body.quaternion.copy(pose).multiply(chestPitch);
    shoulders.position.set(0, 0.326 - 0.098 * d, -0.099 - 0.03 * d).applyQuaternion(pose).add(shirt.position);
    shoulders.quaternion.copy(pose).multiply(across);
    head.position.set(lean, hipY + 0.607 - 0.14 * d, -0.045 + 0.02 * d);
    bone(neck, shoulders.position, head.position);
    neck.scale.y = shoulders.position.distanceTo(head.position) / 0.18;
    for (const { side, upper, forearm, palm, thumb } of hands) {
      const lift = 0.219 + 1.32 * arc + 0.15 * d + 0.075 * side;
      shoulder.set(side * 0.199, 0, 0).applyQuaternion(pose).add(shoulders.position);
      elbow.set(side * 0.307 * Math.sin(lift), -0.307 * Math.cos(lift), 0.044 + 0.056 * d).add(shoulder);
      wrist
        .set(side * 0.243 * Math.sin(lift + 0.16), -0.22 * Math.cos(lift + 0.18), -0.15 - 0.044 * d)
        .add(elbow);
      end.set(side * 0.114 * Math.sin(lift - 0.06), -0.103 * Math.cos(lift - 0.06), -0.065).add(wrist);
      bone(upper, shoulder, elbow);
      bone(forearm, elbow, wrist);
      bone(palm, wrist, end);
      end.x -= side * 0.042;
      end.z -= 0.028;
      bone(thumb, wrist, end);
    }
  };
}

export function world(scene, renderer, footprint) {
  softShadow();
  const park = createPark();
  scene.add(park);
  const rig = lightRig(scene, renderer, park);
  const floor = pavement(scene, renderer, footprint);
  const leaves = scatter(scene);
  const weather = atmosphere(scene);
  return (skater, deck, forward, time = 0, camera = null, style = 0, low = false) => {
    rig.apply(style);
    rig.skyTick(time);
    rig.time = time;
    rig.forward = forward;
    if (leaves) leaves(time, rig, forward);
    weather(rig, time, skater, deck, forward, low);
    park.userData.tick?.(time);
    rig.update(skater.position, forward, low);
    floor(deck, camera, rig, forward, low);
    return rig;
  };
}
