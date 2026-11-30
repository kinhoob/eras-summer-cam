import { openLens, lensDuration } from './lens-motion.js';

export function playCameraIntro() {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  if (preference.matches || location.hash) return;

  const reveal = document.querySelectorAll('.masthead, .source-actions, #edit-controls, .collection');
  const animations = [openLens()];
  for (const element of reveal) {
    element.inert = true;
    const animation = element.animate([
      { opacity: 0, translate: '0 4px' },
      { opacity: 1, translate: '0 0' },
    ], {
      duration: 420, delay: lensDuration * .72,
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
