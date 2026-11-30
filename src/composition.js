import { applyTreatment } from './treatments.js';

const signatureLogos = {};

export async function loadSignature() {
  await Promise.all(Object.entries({ light: 'eras-logo.png', dark: 'eras-logo-dark.png' }).map(
    async ([tone, filename]) => {
      const logo = new Image();
      logo.src = `${import.meta.env.BASE_URL}${filename}`;
      await logo.decode();
      signatureLogos[tone] = logo;
    },
  ));
}

export const frames = [
  { id: 'ivory', name: 'Marfim', paper: '#f8f2e5', ink: '#39404b', border: .05, footer: .18 },
  { id: 'white', name: 'Branca', paper: '#fff', ink: '#313540', border: .05, footer: .18 },
  { id: 'contact', name: 'Negativo 35 mm', paper: '#23201f', ink: '#ffc17d', border: .10, footer: .19, detail: 'perforations', dark: true },
  { id: 'postal', name: 'Cartão-postal', paper: '#eadab9', ink: '#544529', border: .075, footer: .22, detail: 'keyline' },
  { id: 'awning', name: 'Listras de praia', paper: '#f7e9ca', ink: '#174854', border: .095, footer: .23, detail: 'awning' },
  { id: 'terracotta', name: 'Terracota', paper: '#924a39', ink: '#fff1d8', border: .065, footer: .21, detail: 'terracotta', dark: true },
];
const framesById = Object.fromEntries(frames.map(frame => [frame.id, frame]));
const proportions = { portrait: [9, 16], landscape: [16, 9] };

export function signaturePattern(seed) {
  let state = seed;
  function random() {
    state = (state + 0x6D2B79F5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  }
  const count = 4 + Math.floor(random() * 4);
  return Array.from({ length: count }, () => ({
    x: .33 + random() * .34,
    y: (random() - .5) * .16,
    scale: .73 + random() * .35,
    angle: (random() - .5) * .46,
  }));
}

export function compose(canvas, image, {
  filter, frame, aspect, original, maxEdge, turns = 0, mirrored = false, panX = .5, panY = .5,
  position = 'center', date = '', zoom = 1, signatureSeed = 0,
}) {
  const sideways = turns % 2 !== 0;
  const imageWidth = sideways ? image.height : image.width;
  const imageHeight = sideways ? image.width : image.height;
  const sourceEdge = Math.max(imageWidth, imageHeight);
  const limit = Math.min(maxEdge, sourceEdge);
  const ratio = proportions[aspect];
  const multiple = ratio ? Math.max(1, Math.floor(limit / 16)) : 0;
  const outerWidth = ratio ? ratio[0] * multiple : Math.max(1, Math.round(imageWidth * limit / sourceEdge));
  const outerHeight = ratio ? ratio[1] * multiple : Math.max(1, Math.round(imageHeight * limit / sourceEdge));
  // Base the border on the shorter edge, with a floor for wide panoramas.
  const unit = Math.max(Math.min(outerWidth, outerHeight), Math.max(outerWidth, outerHeight) * .24);
  const design = framesById[frame] ?? frames[0];
  const border = original ? 0 : Math.max(1, Math.round(unit * design.border));
  const footer = original ? 0 : Math.max(1, Math.round(unit * design.footer));
  const width = ratio ? outerWidth - 2 * border : outerWidth;
  const height = ratio ? outerHeight - border - footer : outerHeight;
  canvas.width = width + 2 * border;
  canvas.height = height + border + footer;

  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  context.fillStyle = original ? '#fff' : design.paper;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const fit = Math.max(width / imageWidth, height / imageHeight);
  const drawWidth = ratio ? imageWidth * fit * zoom : width;
  const drawHeight = ratio ? imageHeight * fit * zoom : height;
  const travelX = Math.max(0, drawWidth - width);
  const travelY = Math.max(0, drawHeight - height);
  context.save();
  context.beginPath();
  context.rect(border, border, width, height);
  context.clip();
  context.translate(border + drawWidth / 2 - travelX * panX, border + drawHeight / 2 - travelY * panY);
  if (mirrored) context.scale(-1, 1);
  context.rotate(turns * Math.PI / 2);
  const bitmapWidth = sideways ? drawHeight : drawWidth;
  const bitmapHeight = sideways ? drawWidth : drawHeight;
  context.drawImage(image, -bitmapWidth / 2, -bitmapHeight / 2, bitmapWidth, bitmapHeight);
  context.restore();

  if (!original) {
    applyTreatment(context, filter, border, border, width, height);
    const signatureHalfWidth = Math.min(width * .42, Math.max(unit * .22, 8));
    const inset = border + signatureHalfWidth;
    const signatureX = position === 'left' ? inset
      : position === 'right' ? canvas.width - inset : canvas.width / 2;
    const repeated = position === 'repeat';
    const pattern = repeated && width >= 10 ? signaturePattern(signatureSeed) : [
      { x: .5, y: 0, scale: 1, angle: 0 },
    ];
    const markSpacing = width / pattern.length;
    if (design.detail === 'perforations') {
      const slotWidth = border * .39;
      const slotHeight = border * .54;
      const spacing = border * 1.24;
      context.fillStyle = '#e5d5b9';
      for (let top = border; top + slotHeight < height + border; top += spacing) {
        const inset = (border - slotWidth) / 2;
        context.fillRect(inset, top, slotWidth, slotHeight);
        context.fillRect(canvas.width - border + inset, top, slotWidth, slotHeight);
      }
    } else if (design.detail === 'keyline') {
      context.strokeStyle = design.ink;
      context.lineWidth = Math.max(.5, unit * .0017);
      const inset = border * .49;
      context.strokeRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2);
    } else if (design.detail === 'awning') {
      const band = border * .62;
      const step = Math.max(1, border * .72);
      const footerTop = height + border;
      context.fillStyle = '#287581';
      for (let x = 0; x < canvas.width; x += step * 2) {
        context.fillRect(x, 0, Math.min(step, canvas.width - x), band);
        context.fillRect(x, footerTop, Math.min(step, canvas.width - x), footer);
      }
      context.fillStyle = design.paper;
      const backingWidth = repeated ? width : signatureHalfWidth * 2;
      context.fillRect(signatureX - backingWidth / 2, footerTop, backingWidth, footer);
    } else if (design.detail === 'terracotta') {
      context.strokeStyle = '#e8ae86';
      context.lineWidth = Math.max(.35, unit * .0017);
      for (const fraction of [.25, .66]) {
        const inset = border * fraction;
        context.strokeRect(inset, inset, canvas.width - 2 * inset, canvas.height - 2 * inset);
      }
    }
    const baseline = height + border + footer / 2;
    const size = Math.max(1, unit * .034);
    const logoCenterY = date ? baseline - size * .56 : baseline;
    context.fillStyle = design.ink;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const logo = signatureLogos[design.dark ? 'light' : 'dark'];
    const baseWidth = Math.min(repeated ? markSpacing * .56 : width, unit * .155);
    for (const [index, mark] of pattern.entries()) {
      const x = pattern.length === 1 ? signatureX : border + (index + mark.x) * markSpacing;
      const markWidth = baseWidth * mark.scale;
      context.save();
      context.translate(x, logoCenterY + mark.y * footer);
      if (mark.angle) context.rotate(mark.angle);
      if (logo) {
        const logoHeight = markWidth * logo.naturalHeight / logo.naturalWidth;
        context.drawImage(logo, -markWidth / 2, -logoHeight / 2, markWidth, logoHeight);
      } else {
        context.font = `bold ${size}px Arial`;
        context.fillText('ERAS LABEL', 0, 0, repeated ? markWidth : signatureHalfWidth * 2);
      }
      context.restore();
    }
    if (date) {
      context.font = `${size * .73}px ui-monospace, monospace`;
      context.fillText(date, signatureX, baseline + size * .69, signatureHalfWidth * 2);
    }
  }
  return { travelX, travelY };
}

export function encodePhoto(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(new File([blob], 'eras-summer-cam.jpg', { type: blob.type }));
      else reject(new Error('Falha ao exportar'));
    }, 'image/jpeg', .94);
  });
}
