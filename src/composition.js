import { applyPhotoAdjustments } from './photo-adjustments.js';
import { launchDateLabel } from './launch.js';
import { applyTreatment } from './treatments.js';
import { drawDateStamp } from './date-stamp.js';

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
  { id: 'aqua', name: 'Aqua Splash', paper: '#85ced1', ink: '#133c43', border: .055, footer: .21 },
  { id: 'white', name: 'Branca', paper: '#fff', ink: '#313540', border: .05, footer: .18 },
  { id: 'contact', name: 'Negativo 35 mm', paper: '#23201f', ink: '#ffc17d', border: .10, footer: .19, detail: 'perforations', dark: true },
  { id: 'postal', name: 'Cartão-postal', paper: '#eadab9', ink: '#544529', border: .075, footer: .22, detail: 'keyline' },
  { id: 'awning', name: 'Listras de praia', paper: '#f7e9ca', ink: '#174854', border: .095, footer: .23, detail: 'awning' },
  { id: 'terracotta', name: 'Terracota', paper: '#924a39', ink: '#fff1d8', border: .065, footer: .21, detail: 'terracotta', dark: true },
];
const framesById = Object.fromEntries(frames.map(frame => [frame.id, frame]));
const proportions = { portrait: [9, 16], landscape: [16, 9] };

export function compose(canvas, image, {
  filter, frame, aspect, original, maxEdge, turns = 0, mirrored = false, panX = .5, panY = .5,
  date = '', zoom = 1, exposureEV = 0, grainStrength, adjustments,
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
    if (exposureEV < 0) {
      context.fillStyle = 'rgba(0,0,0,' + (1 - 2 ** exposureEV) + ')';
      context.fillRect(border, border, width, height);
    }
    applyTreatment(context, filter, border, border, width, height, grainStrength, (adjustments?.intensity ?? 100) / 100);
    applyPhotoAdjustments(context, border, border, width, height, adjustments);
    if (date) drawDateStamp(context, date, border, border, width, height);
    const footerTop = height + border;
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
      context.fillStyle = '#287581';
      for (let x = 0; x < canvas.width; x += step * 2) {
        context.fillRect(x, 0, Math.min(step, canvas.width - x), band);
        context.fillRect(x, footerTop, Math.min(step, canvas.width - x), footer);
      }
      context.fillStyle = design.paper;
      context.fillRect(border, footerTop, width, footer * .92);
    } else if (design.detail === 'terracotta') {
      context.strokeStyle = '#e8ae86';
      context.lineWidth = Math.max(.35, unit * .0017);
      for (const fraction of [.25, .66]) {
        const inset = border * fraction;
        context.strokeRect(inset, inset, canvas.width - 2 * inset, canvas.height - 2 * inset);
      }
    }
    const inset = Math.min(width * .08, unit * .04);
    const left = border + inset;
    const right = border + width - inset;
    const logoCenter = footerTop + footer * .32;
    const size = Math.max(1, Math.min(unit * .034, footer * .22));
    context.fillStyle = design.ink;
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    const logo = signatureLogos[design.dark ? 'light' : 'dark'];
    if (logo) {
      const logoWidth = Math.min(width * .3, unit * .17);
      const logoHeight = logoWidth * logo.naturalHeight / logo.naturalWidth;
      context.drawImage(logo, left, logoCenter - logoHeight / 2, logoWidth, logoHeight);
    } else {
      context.font = `bold ${size}px Arial`;
      context.fillText('ERAS', left, logoCenter, width * .3);
    }
    context.font = `italic ${size * .83}px Georgia, serif`;
    context.fillText('est. 2025', left, footerTop + footer * .52, width * .34);
    context.font = `600 ${size}px ui-monospace, monospace`;
    context.textAlign = 'right';
    context.fillText('SUMMER ARCHIVES', right, footerTop + footer * (launchDateLabel ? .26 : .43), width * .6);
    if (launchDateLabel) {
      context.font = '600 ' + size * .83 + 'px ui-monospace, monospace';
      context.fillText(launchDateLabel, right, footerTop + footer * .49, width * .6);
    }
    context.save();
    context.textAlign = 'center';
    context.font = '700 ' + size * 1.35 + 'px ui-monospace, monospace';
    context.fillText('eraslabel.com', canvas.width / 2, footerTop + footer * .80, width * .78);
    context.restore();
  }
  return { travelX, travelY };
}

export function encodePhoto(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(new File([blob], 'eras-summer-archives.jpg', { type: blob.type }));
      else reject(new Error('Falha ao exportar'));
    }, 'image/jpeg', .94);
  });
}
