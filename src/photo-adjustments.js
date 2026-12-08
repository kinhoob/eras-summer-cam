export function applyPhotoAdjustments(context, left, top, width, height, settings = {}) {
  const { saturation = 0, highlights = 0, shadows = 0, blacks = 0, whites = 0 } = settings;
  if (!(saturation || highlights || shadows || blacks || whites)) return;
  const pixels = context.getImageData(left, top, width, height);
  const data = pixels.data;
  const tonalShift = Float32Array.from({ length: 256 }, (_, index) => {
    const level = index / 255;
    const dark = 1 - level;
    const offset = .48 * (highlights * 4 * level ** 3 * dark + shadows * 4 * dark ** 3 * level
      + blacks * dark ** 5 + whites * level ** 5);
    return Math.max(-index, Math.min(255 - index, offset));
  });
  const strength = 1 + saturation / 100;
  for (let index = 0; index < data.length; index += 4) {
    const gray = Math.round(.2126 * data[index] + .7152 * data[index + 1] + .0722 * data[index + 2]);
    const adjusted = gray + tonalShift[gray];
    data[index] = adjusted + (data[index] - gray) * strength;
    data[index + 1] = adjusted + (data[index + 1] - gray) * strength;
    data[index + 2] = adjusted + (data[index + 2] - gray) * strength;
  }
  context.putImageData(pixels, left, top);
}
