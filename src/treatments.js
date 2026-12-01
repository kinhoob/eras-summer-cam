const profiles = {
  film: {
    curve: [9, 47, 128, 207, 248], saturation: 1.16, vibrance: .28, warmth: 13, grain: 22, size: 1.45, vignette: .12,
    shadows: [1, 2, 3], highlights: [7, 3, -6], glow: 4, leak: 10,
  },
  digital: {
    curve: [1, 36, 138, 224, 253], saturation: 1.19, vibrance: .17, warmth: 5, grain: 8, size: .85, vignette: .08,
    shadows: [-7, 1, 8], highlights: [5, 2, -2], glow: 3,
  },
  golden: {
    curve: [20, 62, 141, 204, 250], saturation: 1.03, vibrance: .22, warmth: 13, grain: 15, size: 1.2, vignette: .08,
    shadows: [-3, 3, 6], highlights: [8, 4, -8], glow: 5, streak: 11,
  },
  mono: {
    curve: [5, 29, 120, 215, 251], saturation: 0, grain: 25, size: 1.65, vignette: .16,
    shadows: [0, 0, 0], highlights: [0, 0, 0],
  },
  reflex: {
    curve: [7, 43, 133, 207, 247], saturation: 1.10, vibrance: .29, warmth: 11, grain: 13, size: 1, vignette: .065,
    shadows: [-6, 3, 7], highlights: [6, 4, -6], glow: 3,
  },
  cine: {
    curve: [11, 34, 124, 205, 242], saturation: .94, vibrance: .24, warmth: 8, grain: 22, size: 1.4, vignette: .16,
    shadows: [-14, 6, 15], highlights: [9, 3, -7], glow: 5, streak: 19,
  },
  toy: {
    curve: [5, 32, 132, 220, 247], saturation: 1.23, vibrance: .22, warmth: 15, grain: 21, size: 1.6, vignette: .26,
    shadows: [6, -4, 10], highlights: [9, 3, -8], glow: 5, leak: 23,
  },
  midnight: {
    curve: [4, 28, 103, 182, 241], saturation: .72, grain: 10, size: .85, vignette: .19,
    shadows: [-23, 9, 35], highlights: [-25, 4, 19], warmth: -15,
  },
  redscale: {
    curve: [7, 38, 133, 213, 246], saturation: .53, grain: 24, size: 1.45, vignette: .17,
    shadows: [21, -6, -21], highlights: [20, 5, -37], warmth: 37, leak: 7,
  },
  infrared: {
    curve: [11, 43, 137, 218, 249], saturation: 1.12, grain: 11, size: 1, vignette: .07,
    shadows: [3, 1, 11], highlights: [5, 2, 5], foliageShift: 1.7,
  },
  chrome: {
    curve: [7, 38, 135, 222, 249], saturation: 1.12, vibrance: .24, warmth: -8, grain: 8, size: .8, vignette: .055,
    shadows: [-5, 2, 11], highlights: [4, 2, 7],
  },
};

export const cameras = [
  ['film', 'Descartável', 'Quente e vibrante', 'disposable'],
  ['digital', 'Compacta CCD', 'Contraste e flash', 'compact'],
  ['reflex', 'Reflex 35 mm', 'Âmbar e contraste', 'reflex'],
  ['golden', 'Instantânea', 'Dourado suave', 'instant'],
  ['cine', 'Super 8', 'Sombras azuladas', 'cine'],
  ['toy', 'Câmera toy', 'Vinheta e luz', 'toy'],
  ['mono', 'Telêmetro P&B', 'Prata e grão', 'rangefinder'],
  ['midnight', 'CCD Noturna', 'Ciano e sombras profundas', 'compact'],
  ['redscale', '35 mm Redscale', 'Vermelho e cobre', 'reflex'],
  ['infrared', 'SLR Infravermelha', 'Verdes em rosa', 'reflex'],
  ['chrome', 'Touch Cromado', 'Azul frio e luz limpa', 'compact'],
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
  const vibrance = profile.vibrance ?? 0;
  const warmth = profile.warmth ?? 0;
  const foliageShift = profile.foliageShift ?? 0;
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
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      const color = saturation + vibrance * (1 - chroma / 255);
      const warm = warmth * 4 * light * (1 - light);
      const foliage = Math.max(0, green - Math.max(red, blue)) * foliageShift;
      data[i] = luminance + (red - input) * color + sr * shadow + hr * highlight + edgeLight + glowAmount + haze * .65 + warm + foliage * 1.1;
      data[i + 1] = luminance + (green - input) * color + sg * shadow + hg * highlight + edgeLight * .42 + haze * .83 + warm * .3 - foliage * .63;
      data[i + 2] = luminance + (blue - input) * color + sb * shadow + hb * highlight + haze * 1.2 - warm * .55 + foliage * .78;
    }
  }
  context.putImageData(pixels, left, top);
}
