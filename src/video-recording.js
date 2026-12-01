const formats = [
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export const canRecordVideo = () =>
  typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';

export function startFilteredRecording(preview) {
  const canvas = document.createElement('canvas');
  canvas.width = preview.width + preview.width % 2;
  canvas.height = preview.height + preview.height % 2;
  const context = canvas.getContext('2d', { alpha: false });

  function writeFrame() {
    const scale = Math.min(canvas.width / preview.width, canvas.height / preview.height);
    const width = preview.width * scale;
    const height = preview.height * scale;
    context.fillStyle = '#10110e';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(preview, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  }

  writeFrame();
  const stream = canvas.captureStream(20);
  const release = () => stream.getTracks().forEach(track => track.stop());
  try {
    const mimeType = formats.find(type => MediaRecorder.isTypeSupported?.(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks = [];
    const finished = new Promise((resolve, reject) => {
      recorder.addEventListener('dataavailable', event => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener('error', event => {
        release();
        reject(event.error ?? new Error('Gravação interrompida'));
      }, { once: true });
      recorder.addEventListener('stop', () => {
        release();
        if (!chunks.length) {
          reject(new Error('Vídeo vazio'));
          return;
        }
        const type = recorder.mimeType || chunks[0].type || 'video/webm';
        resolve(new Blob(chunks, { type }));
      }, { once: true });
    });
    recorder.start(1000);
    return {
      writeFrame,
      finished,
      stop() { if (recorder.state !== 'inactive') recorder.stop(); },
    };
  } catch (error) {
    release();
    throw error;
  }
}
