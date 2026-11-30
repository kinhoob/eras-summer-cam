const bladeCount = 8;

export function irisShape(width, height, opening) {
  const radius = Math.max(.1, Math.hypot(width, height) * .68 * opening);
  const outline = ['0 0', '100% 0', '100% 100%', '0 100%', '0 0'];
  const aperture = Array.from({ length: bladeCount }, (_, index) => {
    const angle = (index + .5) * 2 * Math.PI / bladeCount - opening * .19;
    return `${width / 2 + Math.cos(angle) * radius}px ${height / 2 + Math.sin(angle) * radius}px`;
  });
  return `polygon(evenodd, ${[...outline, ...aperture, aperture[0]].join(', ')})`;
}

export const lensDuration = 1640;

export function openLens() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const blades = document.createElement('div');
  blades.className = 'lens-blades';
  blades.setAttribute('aria-hidden', 'true');
  document.body.append(blades);
  const animation = blades.animate([
    { opening: 0, opacity: 1, offset: 0 },
    { opening: 0, opacity: 1, offset: .13, easing: 'cubic-bezier(.45,.05,.45,1)' },
    { opening: .22, opacity: 1, offset: .46, easing: 'cubic-bezier(.26,.55,.24,1)' },
    { opening: .86, opacity: .94, offset: .84, easing: 'ease-out' },
    { opening: 1, opacity: 0, offset: 1 },
  ].map(({ opening, ...frame }) => ({ ...frame, clipPath: irisShape(width, height, opening) })),
  { duration: lensDuration, fill: 'both' });
  animation.finished.then(() => blades.remove(), () => blades.remove());
  return animation;
}
