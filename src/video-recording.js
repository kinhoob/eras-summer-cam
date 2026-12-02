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
  return { writeFrame, ...startStreamRecording(stream, release) };
}

export function startStreamRecording(stream, release = () => {}) {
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
      finished,
      stop() { if (recorder.state !== 'inactive') recorder.stop(); },
    };
  } catch (error) {
    release();
    throw error;
  }
}

export async function renderRecording(blob, paint, signal) {
  const source = document.createElement('video');
  source.muted = true;
  source.playsInline = true;
  source.className = 'video-render-source';
  const url = URL.createObjectURL(blob);
  source.src = url;
  const preview = document.createElement('canvas');
  let output;
  let frame;
  let complete;
  const abort = () => {
    source.pause();
    if (complete) complete.reject(signal.reason);
  };
  signal.throwIfAborted();
  signal.addEventListener('abort', abort, { once: true });
  document.body.append(source);
  try {
    await source.play();
    signal.throwIfAborted();
    paint(preview, source);
    output = startFilteredRecording(preview);
    await new Promise((resolve, reject) => {
      complete = { reject };
      output.finished.catch(reject);
      source.addEventListener('ended', resolve, { once: true });
      source.addEventListener('error', reject, { once: true });
      function draw() {
        if (source.ended || signal.aborted) return;
        try {
          paint(preview, source);
          output.writeFrame();
          schedule();
        } catch (error) {
          reject(error);
        }
      }
      function schedule() {
        frame = source.requestVideoFrameCallback
          ? source.requestVideoFrameCallback(draw)
          : requestAnimationFrame(draw);
      }
      schedule();
    });
    output.stop();
    return await output.finished;
  } finally {
    signal.removeEventListener('abort', abort);
    if (source.cancelVideoFrameCallback) source.cancelVideoFrameCallback(frame);
    else cancelAnimationFrame(frame);
    output?.stop();
    source.pause();
    source.remove();
    URL.revokeObjectURL(url);
  }
}
