// Mockup size followed by the screen bounds, with a small bleed below the transparent bezel.
export const mockups = {
  digital: [397, 280, 21, 79, 224, 171],
  plain: [724, 350, 76, 21, 607, 309],
  mono: [334, 537, 40, 51, 253, 191],
  golden: [347, 561, 37, 31, 278, 212],
  midnight: [373, 642, 26, 123, 318, 241],
  infrared: [229, 435, 17, 59, 194, 316],
  toy: [193, 435, 29, 114, 135, 98],
  redscale: [263, 619, 42, 82, 178, 220],
  reflex: [368, 576, 47, 36, 222, 285],
  film: [474, 302, 44, 67, 281, 212],
  cine: [626, 352, 71, 39, 359, 272],
  chrome: [463, 247, 75, 20, 310, 209],
};

export function showMockup(stage, artwork, name) {
  const [width, height, x, y, screenWidth, screenHeight] = mockups[name];
  stage.style.setProperty('--mock-ratio', width / height);
  stage.style.setProperty('--display-x', `${100 * x / width}%`);
  stage.style.setProperty('--display-y', `${100 * y / height}%`);
  stage.style.setProperty('--display-w', `${100 * screenWidth / width}%`);
  stage.style.setProperty('--display-h', `${100 * screenHeight / height}%`);
  const url = `${import.meta.env.BASE_URL}devices/${name}.png`;
  if (artwork.getAttribute('src') !== url) artwork.src = url;
}
