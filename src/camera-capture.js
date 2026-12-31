export function drawCameraFrame(canvas, video, brightness, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  context.drawImage(video, 0, 0, width, height);
  if (brightness < 1) {
    context.fillStyle = `rgba(0,0,0,${1 - brightness})`;
    context.fillRect(0, 0, width, height);
  }
  return context;
}

export const boothLayouts = {
  duo: { count: 2, columns: 2, name: 'Dupla' },
  strip3: { count: 3, columns: 1, name: 'Tira · 3' },
  strip4: { count: 4, columns: 1, name: 'Tira · 4' },
  grid4: { count: 4, columns: 2, name: 'Grade 2×2' },
};

export function boothCrop(photo, width, height, { zoom = 1, x = .5, y = .5 } = {}) {
  const scale = Math.max(width / photo.width, height / photo.height) * zoom;
  const cropWidth = Math.min(photo.width, width / scale);
  const cropHeight = Math.min(photo.height, height / scale);
  return [(photo.width - cropWidth) * x, (photo.height - cropHeight) * y, cropWidth, cropHeight];
}

export function makeBoothPhoto(photos, layout, crops = [], maxCellWidth = 1440) {
  const { columns } = layout;
  const rows = Math.ceil(layout.count / columns);
  const strip = document.createElement('canvas');
  const width = Math.min(maxCellWidth, columns === 1 && rows === 4 ? 1250 : 1440, ...photos.filter(Boolean).map(photo => photo.width));
  const height = Math.max(1, Math.round(width * .67));
  const gap = Math.max(1, Math.round(width * .022));
  strip.width = width * columns + gap * (columns - 1);
  strip.height = height * rows + gap * (rows - 1);
  const context = strip.getContext('2d');
  context.fillStyle = '#f5ead3';
  context.fillRect(0, 0, strip.width, strip.height);
  for (let index = 0; index < layout.count; index++) {
    if (photos[index]) continue;
    context.fillStyle = '#e2d6be';
    context.fillRect((index % columns) * (width + gap), Math.floor(index / columns) * (height + gap), width, height);
  }
  photos.forEach((photo, index) => {
    if (!photo) return;
    context.drawImage(photo, ...boothCrop(photo, width, height, crops[index]), (index % columns) * (width + gap),
      Math.floor(index / columns) * (height + gap), width, height);
  });
  return strip;
}

export async function focusCamera(track, point) {
  const modes = track.getCapabilities?.().focusMode ?? [];
  const canMeter = navigator.mediaDevices.getSupportedConstraints?.().pointsOfInterest
    || 'pointsOfInterest' in (track.getSettings?.() ?? {});
  const mode = canMeter && modes.includes('continuous') ? 'continuous'
    : modes.includes('single-shot') ? 'single-shot' : modes.includes('continuous') ? 'continuous' : undefined;
  if (!mode && !canMeter) return false;
  const current = track.getConstraints();
  const constraints = { ...current };
  if (mode) constraints.focusMode = { exact: mode };
  if (canMeter) constraints.pointsOfInterest = [point];
  try {
    await track.applyConstraints(constraints);
    return true;
  } catch {
    return false;
  }
}
