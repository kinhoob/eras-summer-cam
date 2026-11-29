const profiles = {
  film: {
    curve: [13, 45, 110, 191, 245], saturation: .91, grain: 22, size: 1.45, vignette: .14,
    shadows: [-5, 2, 4], highlights: [10, 4, -9], glow: 4, leak: 8,
  },
  digital: {
    curve: [0, 36, 131, 225, 255], saturation: 1.16, grain: 10, size: .85, vignette: .085,
    shadows: [-7, 2, 11], highlights: [7, 2, -3], glow: 6,
  },
  golden: {
    curve: [19, 58, 131, 202, 250], saturation: .88, grain: 17, size: 1.2, vignette: .09,
    shadows: [-5, 4, 9], highlights: [9, 5, -7], glow: 7, streak: 15,
  },
  mono: {
    curve: [5, 29, 120, 215, 251], saturation: 0, grain: 25, size: 1.65, vignette: .16,
    shadows: [0, 0, 0], highlights: [0, 0, 0],
  },
  reflex: {
    curve: [6, 43, 129, 209, 249], saturation: .92, grain: 12, size: 1, vignette: .065,
    shadows: [-4, 3, 6], highlights: [7, 3, -8], glow: 3,
  },
  cine: {
    curve: [12, 34, 118, 198, 242], saturation: .76, grain: 22, size: 1.4, vignette: .16,
    shadows: [-15, 6, 15], highlights: [7, 1, -6], glow: 6, streak: 23,
  },
  toy: {
    curve: [5, 30, 123, 219, 249], saturation: 1.08, grain: 21, size: 1.6, vignette: .31,
    shadows: [7, -4, 14], highlights: [13, 2, -12], glow: 7, leak: 21,
  },
};

export const cameras = [
  ['film', 'Descartável', 'Filme quente', 'disposable'],
  ['digital', 'Compacta CCD', 'Contraste e flash', 'compact'],
  ['reflex', 'Reflex 35 mm', 'Tons naturais', 'reflex'],
  ['golden', 'Instantânea', 'Pastel dourado', 'instant'],
  ['cine', 'Super 8', 'Sombras azuladas', 'cine'],
  ['toy', 'Câmera toy', 'Vinheta e luz', 'toy'],
  ['mono', 'Telêmetro P&B', 'Prata e grão', 'rangefinder'],
  ['plain', 'Original', 'Sem tratamento', 'original'],
];

function toneTable(profile) {
  const curve = profile.curve;
  return Float32Array.from({ length: 256 }, (_, level) => {
    const position = level * 4 / 255;
    const index = Math.min(3, Math.floor(position));
    const t = position - index;
    const start = curve[index];
    const end = curve[index + 1];
    const slopeIn = (end - curve[Math.max(0, index - 1)]) / (index === 0 ? 1 : 2);
    const slopeOut = (curve[Math.min(4, index + 2)] - start) / (index === 3 ? 1 : 2);
    return start + t * (slopeIn + t * (3 * (end - start) - 2 * slopeIn - slopeOut
      + t * (2 * (start - end) + slopeIn + slopeOut)));
  });
}

const curves = Object.fromEntries(
  Object.entries(profiles).map(([name, profile]) => [name, toneTable(profile)]),
);

function grainSample(x, y) {
  const seed = Math.imul(x + 1723, 0x1f123bb5) ^ Math.imul(y + 3313, 0x5f356495);
  const hash = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  const mixed = hash ^ (hash >>> 16);
  return ((mixed & 255) + ((mixed >>> 8) & 255)) / 255 - 1;
}

export function applyTreatment(context, name, left, top, width, height) {
  const profile = profiles[name];
  if (!profile) return;
  const tone = curves[name];
  const pixels = context.getImageData(left, top, width, height);
  const data = pixels.data;
  const edge = Math.max(width, height);
  const grainScale = 900 / (edge * profile.size);
  const grainX = Int32Array.from({ length: width }, (_, x) => Math.round(x * grainScale));
  const falloffX = Float32Array.from({ length: width }, (_, x) => ((x + .5) / width - .5) ** 2);
  const saturation = profile.saturation;
  const [sr, sg, sb] = profile.shadows;
  const [hr, hg, hb] = profile.highlights;
  const glow = profile.glow ?? 0;
  const leak = profile.leak ?? 0;
  const streak = profile.streak ?? 0;
  const lightBand = Float32Array.from({ length: width }, (_, x) => {
    const position = x / width;
    const broad = (position - .74) / .12;
    const narrow = (position - .31) / .035;
    return streak * (Math.exp(-broad * broad) + .52 * Math.exp(-narrow * narrow));
  });

  for (let y = 0, i = 0; y < height; y++) {
    const grainY = Math.round(y * grainScale);
    const falloffY = ((y + .5) / height - .5) ** 2;
    const leakY = 1 - .75 * (y / height);
    for (let x = 0; x < width; x++, i += 4) {
      const red = data[i];
      const green = data[i + 1];
      const blue = data[i + 2];
      const input = Math.round(.2126 * red + .7152 * green + .0722 * blue);
      const light = input / 255;
      const shadow = (1 - light) ** 2;
      const highlight = light ** 2;
      const vignette = 1 - profile.vignette * ((falloffX[x] + falloffY) * 2);
      const grain = grainSample(grainX[x], grainY) * profile.grain * (.42 + .58 * (1 - light));
      const glowAmount = glow * highlight * light;
      const edgeLight = leak * (1 - x / width) ** 8 * leakY;
      const luminance = tone[input] * vignette + grain + glowAmount * .5;
      const haze = lightBand[x] * leakY * (1 - .7 * light);
      data[i] = luminance + (red - input) * saturation + sr * shadow + hr * highlight + edgeLight + glowAmount + haze * .65;
      data[i + 1] = luminance + (green - input) * saturation + sg * shadow + hg * highlight + edgeLight * .42 + haze * .83;
      data[i + 2] = luminance + (blue - input) * saturation + sb * shadow + hb * highlight + haze * 1.2;
    }
  }
  context.putImageData(pixels, left, top);
}
