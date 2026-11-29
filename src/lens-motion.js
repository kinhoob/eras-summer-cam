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

export async function blinkLens(visor, onClosed) {
  const { width, height } = visor.getBoundingClientRect();
  if (!width || !height) return onClosed();
  const blades = document.createElement('div');
  blades.className = 'lens-blades';
  blades.setAttribute('aria-hidden', 'true');
  visor.append(blades);
  const frames = fractions => fractions.map(opening => ({ clipPath: irisShape(width, height, opening) }));
  try {
    await blades.animate(frames([1, .37, 0]), {
      duration: 145, easing: 'cubic-bezier(.3,.06,.72,.55)', fill: 'forwards',
    }).finished;
    if (!onClosed()) return false;
    await blades.animate(frames([0, .22, .63, 1]), {
      duration: 230, easing: 'cubic-bezier(.22,.7,.26,1)', fill: 'both',
    }).finished;
    return true;
  } finally {
    blades.remove();
  }
}
