import { applyTreatment } from './treatments.js';

// Replace the typographic signature with the approved logo asset when available.
const signature = 'ERAS LABEL';
const collection = 'COLEÇÃO DE VERÃO';

export const frames = [
  { id: 'ivory', name: 'Marfim', paper: '#f8f2e5', ink: '#39404b', border: .05, footer: .18 },
  { id: 'white', name: 'Branca', paper: '#fff', ink: '#313540', border: .05, footer: .18 },
  { id: 'contact', name: 'Negativo 35 mm', paper: '#23201f', ink: '#ffc17d', border: .10, footer: .19, detail: 'perforations' },
  { id: 'postal', name: 'Cartão-postal', paper: '#eadab9', ink: '#544529', border: .075, footer: .22, detail: 'keyline' },
  { id: 'blue', name: 'Azul-piscina', paper: '#c7e7ed', ink: '#21475a', border: .07, footer: .20, detail: 'keyline' },
  { id: 'black', name: 'Borda preta', paper: '#151619', ink: '#eae6da', border: .028, footer: .15 },
];
const framesById = Object.fromEntries(frames.map(frame => [frame.id, frame]));

export function compose(canvas, image, { filter, frame, original, maxEdge }) {
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  // Base the border on the shorter edge, with a floor for wide panoramas.
  const unit = Math.max(Math.min(width, height), Math.max(width, height) * .24);
  const design = framesById[frame] ?? frames[0];
  const border = original ? 0 : Math.max(1, Math.round(unit * design.border));
  const footer = original ? 0 : Math.max(1, Math.round(unit * design.footer));
  canvas.width = width + 2 * border;
  canvas.height = height + border + footer;

  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  context.fillStyle = original ? '#fff' : design.paper;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, border, border, width, height);

  if (!original) {
    applyTreatment(context, filter, border, border, width, height);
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
    }
    const center = canvas.width / 2;
    const baseline = height + border + footer / 2;
    const size = Math.max(1, unit * .034);
    context.fillStyle = design.ink;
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
