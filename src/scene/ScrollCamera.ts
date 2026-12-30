import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import * as THREE from "three";

gsap.registerPlugin(ScrollTrigger);

export interface CameraRigState {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
}

export function attachScrollCamera(
  rig: CameraRigState,
  prefersReducedMotion: boolean,
): () => void {
  if (prefersReducedMotion) {
    return () => {};
  }

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: document.documentElement,
      start: "top top",
      end: "bottom bottom",
      scrub: 1.15,
    },
  });

  tl.to(rig, { x: -1.1, y: 0.45, z: 7.4, lookX: 0.4, lookY: -0.2, duration: 1 })
    .to(rig, { x: 1.35, y: -0.65, z: 6.7, lookX: -0.35, lookY: 0.15, duration: 1 })
    .to(rig, { x: -0.85, y: -1.15, z: 7.8, lookX: 0.25, lookY: -0.3, duration: 1 })
    .to(rig, { x: 0.65, y: 0.25, z: 7.1, lookX: 0.0, lookY: 0.0, duration: 1 });

  return () => {
    tl.scrollTrigger?.kill();
    tl.kill();
  };
}

export function applyCameraRig(
  camera: THREE.PerspectiveCamera,
  rig: CameraRigState,
  pointerOffset: THREE.Vector2,
): void {
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, rig.x + pointerOffset.x * 0.55, 0.07);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, rig.y + pointerOffset.y * 0.35, 0.07);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, rig.z, 0.07);
  camera.lookAt(rig.lookX, rig.lookY, -0.7);
}
