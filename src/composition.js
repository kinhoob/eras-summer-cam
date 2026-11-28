import { applyTreatment } from './treatments.js';

// Replace the typographic signature with the approved logo asset when available.
const signature = 'ERAS LABEL';
const collection = 'COLEÇÃO DE VERÃO';

export function compose(canvas, image, { filter, frame, original, maxEdge }) {
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  // Base the border on the shorter edge, with a floor for wide panoramas.
  const unit = Math.max(Math.min(width, height), Math.max(width, height) * .24);
  const border = original ? 0 : Math.max(1, Math.round(unit * .05));
  const footer = original ? 0 : Math.max(1, Math.round(unit * .18));
  canvas.width = width + 2 * border;
  canvas.height = height + border + footer;

  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  context.fillStyle = original || frame === 'white' ? '#fff' : '#f8f2e5';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, border, border, width, height);

  if (!original) {
    applyTreatment(context, filter, border, border, width, height);
    const center = canvas.width / 2;
    const baseline = height + border + footer / 2;
    const size = Math.max(1, unit * .034);
    context.fillStyle = '#39404b';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `bold ${size}px Arial`;
    context.fillText(signature, center, baseline - size * .56, width);
    context.font = `${size * .73}px Arial`;
    context.fillText(collection, center, baseline + size * .69, width);
  }
}

export function encodePhoto(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(new File([blob], 'eras-summer-cam.jpg', { type: blob.type }));
      else reject(new Error('Falha ao exportar'));
    }, 'image/jpeg', .94);
  });
}
