import { Object3D } from 'three';
import { blinkLens, lensDuration } from './lens-motion.js';

const poses = [
  { offset: 0, position: [-.1, -105, -2050], rotation: [.35, -.86, -.14], opacity: 0 },
  { offset: .22, position: [-.075, -76, -1430], rotation: [.27, -.66, -.1], opacity: 1 },
  { offset: .63, position: [-.025, -26, -260], rotation: [.09, -.24, -.036], opacity: 1 },
  { offset: .88, position: [0, 2, 10], rotation: [-.014, .025, .004], opacity: 1 },
  { offset: 1, position: [0, 0, 0], rotation: [0, 0, 0], opacity: 1 },
];
const arrivalDuration = 1760;
const arrivalDelay = 320;

export function playCameraIntro() {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  if (preference.matches || location.hash) return;

  const device = document.querySelector('.camera-body');
  const reveal = document.querySelectorAll('.masthead, .source-actions, #edit-controls, .collection');
  const width = device.getBoundingClientRect().width;
  const camera = new Object3D();
  const intro = device.animate(poses.map(({ offset, position, rotation, opacity }) => {
    camera.position.set(position[0] * width, position[1], position[2]);
    camera.rotation.set(...rotation);
    camera.updateMatrix();
    return {
      offset,
      opacity,
      transform: `perspective(950px) matrix3d(${camera.matrix.elements.join(',')})`,
    };
  }), {
    duration: arrivalDuration, delay: arrivalDelay, fill: 'backwards',
    easing: 'cubic-bezier(.32, .15, .3, 1)',
  });

  const lens = blinkLens();
  const animations = [intro, lens];
  for (const element of reveal) {
    element.inert = true;
    const animation = element.animate([
      { opacity: 0, translate: '0 9px' },
      { opacity: 1, translate: '0 0' },
    ], {
      duration: 300, delay: Math.max(lensDuration, arrivalDelay + arrivalDuration),
      fill: 'backwards', easing: 'cubic-bezier(.2, .75, .34, 1)',
    });
    animations.push(animation);
    animation.finished.catch(() => {}).finally(() => { element.inert = false; });
  }

  function skipMotion(event) {
    if (event.matches) animations.forEach(animation => animation.finish());
  }

  preference.addEventListener('change', skipMotion);
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    preference.removeEventListener('change', skipMotion);
  });
}
