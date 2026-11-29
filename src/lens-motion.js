const bladeCount = 8;

export function irisShape(width, height, opening) {
  const radius = Math.max(.1, Math.hypot(width, height) * .68 * opening);
  const outline = ['0 0', '100% 0', '100% 100%', '0 100%', '0 0'];
  const aperture = Array.from({ length: bladeCount }, (_, index) => {
    const angle = (index + .5) * 2 * Math.PI / bladeCount - opening * .35;
    return `${width / 2 + Math.cos(angle) * radius}px ${height / 2 + Math.sin(angle) * radius}px`;
  });
  return `polygon(evenodd, ${[...outline, ...aperture, aperture[0]].join(', ')})`;
}

export const lensDuration = 400;

export function blinkLens(visor, delay) {
  const width = visor.clientWidth;
  const height = visor.clientHeight;
  const blades = document.createElement('div');
  blades.className = 'lens-blades';
  blades.setAttribute('aria-hidden', 'true');
  visor.append(blades);
  const animation = blades.animate([
    { opening: 1, offset: 0, easing: 'ease-in' },
    { opening: 0, offset: .33 },
    { opening: 0, offset: .43, easing: 'cubic-bezier(.22,.7,.26,1)' },
    { opening: 1, offset: 1 },
  ].map(({ opening, ...frame }) => ({ ...frame, clipPath: irisShape(width, height, opening) })),
  { delay, duration: lensDuration, fill: 'both' });
  animation.finished.then(() => blades.remove(), () => blades.remove());
  return animation;
}
