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

export function makePhotoStrip(photos) {
  const strip = document.createElement('canvas');
  const width = Math.min(1440, ...photos.map(photo => photo.width));
  const height = Math.max(1, Math.round(width * .67));
  const gap = Math.max(1, Math.round(width * .022));
  strip.width = width;
  strip.height = height * photos.length + gap * (photos.length - 1);
  const context = strip.getContext('2d');
  context.fillStyle = '#f5ead3';
  context.fillRect(0, 0, width, strip.height);
  photos.forEach((photo, index) => {
    const scale = Math.max(width / photo.width, height / photo.height);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    context.drawImage(photo, (photo.width - cropWidth) / 2, (photo.height - cropHeight) / 2,
      cropWidth, cropHeight, 0, index * (height + gap), width, height);
  });
  return strip;
}
