const profiles = {
  film: {
    curve: [9, 35, 120, 209, 244], saturation: .91, vibrance: .14, warmth: 9, grain: 22, size: 1.42, vignette: .19,
    shadows: [-6, 10, -2], highlights: [10, 5, -9], glow: 4, leak: 5, sky: -.08, foliage: .15,
  },
  digital: {
    curve: [0, 29, 146, 232, 255], saturation: 1.06, vibrance: .12, warmth: 1, grain: 7, size: .78, vignette: .06,
    shadows: [-7, 0, 9], highlights: [3, 1, 0], glow: 3, sky: .28, reds: .12,
  },
  golden: {
    curve: [18, 56, 122, 202, 243], saturation: .92, vibrance: .13, warmth: 16, grain: 16, size: .9, vignette: .07,
    shadows: [7, 7, -4], highlights: [15, 10, -9], glow: 7, sky: -.13, foliage: -.14,
  },
  mono: {
    curve: [2, 26, 116, 221, 254], saturation: 0, grain: 29, size: 1.7, vignette: .17,
    shadows: [0, 0, 0], highlights: [0, 0, 0], sky: -.27, reds: .14,
  },
  reflex: {
    curve: [5, 40, 126, 204, 248], saturation: .96, vibrance: .23, warmth: 5, grain: 15, size: 1.12, vignette: .08,
    shadows: [-5, 4, 2], highlights: [8, 5, -4], glow: 2, foliage: .22, sky: -.08,
  },
  cine: {
    curve: [15, 43, 119, 199, 241], saturation: .88, vibrance: .12, warmth: 1, grain: 21, size: 1.4, vignette: .17,
    shadows: [-13, 7, 10], highlights: [10, 7, -4], glow: 3, sky: .26, reds: .13, foliage: -.08,
  },
  toy: {
    curve: [4, 32, 135, 222, 249], saturation: 1.23, vibrance: .2, warmth: 10, grain: 22, size: 1.62, vignette: .34,
    shadows: [12, -8, 17], highlights: [9, 2, -7], glow: 5, leak: 24, reds: .20, sky: .13,
  },
  midnight: {
    curve: [8, 27, 109, 197, 245], saturation: .83, vibrance: .10, warmth: 13, grain: 19, size: 1.12, vignette: .21,
    shadows: [-8, 4, 1], highlights: [14, 7, -12], glow: 8, sky: -.15, foliage: -.10,
  },
  redscale: {
    curve: [11, 42, 132, 214, 246], saturation: .43, grain: 26, size: 1.55, vignette: .19,
    shadows: [25, -8, -21], highlights: [22, 6, -37], warmth: 33, leak: 6, sky: -.24, reds: .16,
  },
  infrared: {
    curve: [9, 38, 134, 218, 249], saturation: .95, vibrance: .12, grain: 13, size: 1.08, vignette: .08,
    shadows: [3, -1, 12], highlights: [6, 1, 4], foliageShift: 1.55, sky: -.16,
  },
  chrome: {
    curve: [12, 49, 143, 222, 253], saturation: .77, vibrance: .19, warmth: -7, grain: 6, size: .8, vignette: .04,
    shadows: [-8, 2, 13], highlights: [1, 3, 8], sky: .15, foliage: -.12,
  },
};

export const cameras = [
  ['film', 'Descartável', 'Sombras oliva e pele quente', 'disposable'],
  ['digital', 'Compacta CCD', 'Flash limpo e azuis vivos', 'compact'],
  ['reflex', 'Reflex 35 mm', 'Verdes densos e luz âmbar', 'reflex'],
  ['golden', 'Instantânea', 'Flash âmbar com realces suaves', 'instant'],
  ['cine', 'Super 8', 'Azuis de verão e vermelhos quentes', 'cine'],
  ['toy', 'Câmera toy', 'Magenta, cor viva e vinheta', 'toy'],
  ['mono', 'Telêmetro P&B', 'Preto e branco com grão grosso', 'rangefinder'],
  ['midnight', 'CCD Noturna', 'Noite dourada e sombras profundas', 'compact'],
  ['redscale', '35 mm Redscale', 'Vermelho e cobre', 'reflex'],
  ['infrared', 'SLR Infravermelha', 'Verdes em rosa', 'reflex'],
  ['chrome', 'Touch Cromado', 'Azul prateado e cores suaves', 'compact'],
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

export const defaultGrainStrength = .4;

export function applyTreatment(context, name, left, top, width, height, grainStrength = defaultGrainStrength, intensity = 1) {
  const profile = profiles[name];
  if (!profile || intensity === 0) return;
  const tone = curves[name];
  const pixels = context.getImageData(left, top, width, height);
  const data = pixels.data;
  const edge = Math.max(width, height);
  const grainScale = 900 / (edge * profile.size);
  const grainAmount = profile.grain * grainStrength;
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
  const sky = profile.sky ?? 0;
  const greens = profile.foliage ?? 0;
  const reds = profile.reds ?? 0;
  const edgeLightByX = Float32Array.from({ length: width }, (_, x) => leak * (1 - x / width) ** 8);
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
      const grain = grainAmount ? grainSample(grainX[x], grainY) * grainAmount * (.42 + .58 * (1 - light)) : 0;
      const glowAmount = glow * highlight * light;
      const edgeLight = edgeLightByX[x] * leakY;
      const blueDominance = Math.max(0, blue - Math.max(red, green));
      const greenDominance = Math.max(0, green - Math.max(red, blue));
      const redDominance = Math.max(0, red - Math.max(green, blue));
      const luminance = (tone[input] - blueDominance * Math.abs(sky) * .32) * vignette + grain + glowAmount * .5;
      const haze = lightBand[x] * leakY * (1 - .7 * light);
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      const color = saturation + vibrance * (1 - chroma / 255);
      const warm = warmth * 4 * light * (1 - light);
      const foliage = greenDominance * foliageShift;
      const blueGrade = blueDominance * sky;
      const greenGrade = greenDominance * greens;
      const redGrade = redDominance * reds;
      const monoMix = saturation === 0 ? redGrade + blueGrade : 0;
      const filteredRed = luminance + (red - input) * color + sr * shadow + hr * highlight + edgeLight + glowAmount + haze * .65 + warm + foliage * 1.1 + monoMix + (saturation === 0 ? 0 : redGrade * .55 - blueGrade * .28);
      const filteredGreen = luminance + (green - input) * color + sg * shadow + hg * highlight + edgeLight * .42 + haze * .83 + warm * .3 - foliage * .63 + monoMix + (saturation === 0 ? 0 : greenGrade * .55 - redGrade * .12);
      const filteredBlue = luminance + (blue - input) * color + sb * shadow + hb * highlight + haze * 1.2 - warm * .55 + foliage * .78 + monoMix + (saturation === 0 ? 0 : blueGrade * .85 - greenGrade * .35 - redGrade * .19);
      data[i] = red + (filteredRed - red) * intensity;
      data[i + 1] = green + (filteredGreen - green) * intensity;
      data[i + 2] = blue + (filteredBlue - blue) * intensity;
    }
  }
  context.putImageData(pixels, left, top);
}
