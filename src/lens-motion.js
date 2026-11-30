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

export const lensDuration = 670;

export function blinkLens() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const blades = document.createElement('div');
  blades.className = 'lens-blades';
  blades.setAttribute('aria-hidden', 'true');
  document.body.append(blades);
  const animation = blades.animate([
    { opening: .12, offset: 0, easing: 'ease-out' },
    { opening: .42, offset: .24, easing: 'ease-in' },
    { opening: 0, offset: .41 },
    { opening: 0, offset: .47, easing: 'cubic-bezier(.22,.7,.26,1)' },
    { opening: 1, offset: 1 },
  ].map(({ opening, ...frame }) => ({ ...frame, clipPath: irisShape(width, height, opening) })),
  { duration: lensDuration, fill: 'both' });
  animation.finished.then(() => blades.remove(), () => blades.remove());
  return animation;
}
