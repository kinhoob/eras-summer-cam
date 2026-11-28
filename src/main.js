import './styles.css';
import { compose, encodePhoto, loadSignature } from './composition.js';
import { playCameraIntro } from './camera-intro.js';
import { createSelectors } from './selectors.js';

const elements = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map(element => [element.id, element]),
);
const { gallery, file, status, mode, screen, photo, viewfinder,
  shutter, cancel, compare, save, share } = elements;
const editor = elements['edit-controls'];
const capture = elements['capture-controls'];
const shutterLabel = elements['shutter-label'];
const cameraRail = elements['camera-options'];
const aspectOptions = elements['aspect-options'];
const selectors = createSelectors(cameraRail, elements['frame-options']);

playCameraIntro();

let image;
let label = '';
let showingOriginal = false;
let stream;
let cameraRequest = 0;
let photoRequest = 0;
let exportRequest = 0;
let exportTimer;
let result;
let previewMotion;

const signatureReady = loadSignature().catch(() => {}).then(() => {
  if (!image || !viewfinder.hidden) return;
  render();
  selectors.refresh(image, true, aspectOptions.querySelector(':checked').value);
});

function report(message = '') {
  status.textContent = message;
}

function render(animate = false) {
  if (!image) return;
  compose(photo, image, {
    filter: selectors.filter, frame: selectors.frame,
    aspect: showingOriginal ? undefined : aspectOptions.querySelector(':checked').value,
    original: showingOriginal, maxEdge: 900,
  });
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    previewMotion?.cancel();
    previewMotion = photo.animate([
      { opacity: .58, transform: 'scale(.977)' },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: 230, easing: 'cubic-bezier(.2,.75,.3,1)' });
  }
  compare.textContent = showingOriginal ? 'Ver edição' : 'Ver original';
  compare.setAttribute('aria-pressed', String(showingOriginal));
  mode.textContent = showingOriginal ? 'Original' : label;
}

function queueExport() {
  const request = ++exportRequest;
  clearTimeout(exportTimer);
  result = null;
  save.disabled = share.disabled = true;
  exportTimer = setTimeout(async () => {
    const canvas = document.createElement('canvas');
    try {
      await signatureReady;
      if (request !== exportRequest) return;
      compose(canvas, image, {
        filter: selectors.filter, frame: selectors.frame,
        aspect: aspectOptions.querySelector(':checked').value, original: false, maxEdge: 4000,
      });
      const encoded = await encodePhoto(canvas);
      if (request !== exportRequest) return;
      result = encoded;
      save.disabled = share.disabled = false;
    } catch {
      if (request === exportRequest) report('Não foi possível preparar a foto para salvar.');
    } finally {
      canvas.width = canvas.height = 1;
    }
  }, 100);
}

function stopCamera() {
  cameraRequest++;
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  viewfinder.srcObject = null;
  viewfinder.hidden = capture.hidden = true;
  photo.hidden = editor.hidden = false;
  shutter.disabled = false;
  shutterLabel.textContent = 'Abrir câmera';
  mode.textContent = label || 'Prévia';
  render();
}

function setImage(bitmap, newLabel) {
  stopCamera();
  image?.close();
  image = bitmap;
  label = newLabel;
  showingOriginal = false;
  compare.disabled = false;
  render(newLabel !== 'Foto de demonstração');
  selectors.refresh(image, true, aspectOptions.querySelector(':checked').value);
  queueExport();
}

function revealScreen() {
  screen.scrollIntoView({ block: 'nearest' });
}

async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    report('Câmera indisponível neste endereço ou navegador. Escolha uma foto da galeria.');
    return;
  }
  photoRequest++;
  const request = ++cameraRequest;
  shutter.disabled = true;
  shutterLabel.textContent = 'Tirar foto';
  mode.textContent = 'Câmera ao vivo';
  photo.hidden = editor.hidden = true;
  viewfinder.hidden = capture.hidden = false;
  report('Aguardando acesso à câmera.');
  revealScreen();

  try {
    const opened = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    });
    if (request !== cameraRequest) {
      opened.getTracks().forEach(track => track.stop());
      return;
    }
    stream = opened;
    viewfinder.srcObject = stream;
    await viewfinder.play();
    if (request !== cameraRequest) return;
    shutter.disabled = false;
    report();
  } catch {
    if (request !== cameraRequest) return;
    stopCamera();
    report('Não foi possível abrir a câmera. Escolha uma foto da galeria.');
  }
}

shutter.addEventListener('click', async () => {
  if (viewfinder.hidden) {
    await openCamera();
    return;
  }
  const request = cameraRequest;
  shutter.disabled = true;
  const canvas = document.createElement('canvas');
  try {
    canvas.width = viewfinder.videoWidth;
    canvas.height = viewfinder.videoHeight;
    canvas.getContext('2d').drawImage(viewfinder, 0, 0);
    const bitmap = await createImageBitmap(canvas);
    if (request !== cameraRequest) {
      bitmap.close();
      return;
    }
    photoRequest++;
    setImage(bitmap, 'Foto capturada');
    report();
  } catch {
    if (request !== cameraRequest) return;
    shutter.disabled = false;
    report('Não foi possível tirar a foto. Tente novamente.');
  }
});

cancel.addEventListener('click', () => {
  stopCamera();
  report();
  shutter.focus();
});
addEventListener('pagehide', stopCamera);
gallery.addEventListener('click', () => file.click());

async function loadPhoto(source, newLabel, isDemo = false) {
  const request = ++photoRequest;
  try {
    const bitmap = await createImageBitmap(await source, { imageOrientation: 'from-image' });
    if (request !== photoRequest) {
      bitmap.close();
      return;
    }
    setImage(bitmap, newLabel);
    report();
    if (!isDemo) revealScreen();
  } catch {
    if (request === photoRequest) report(isDemo
      ? 'Escolha uma foto para começar.'
      : 'Não foi possível abrir essa imagem. Tente uma foto em JPEG ou PNG.');
  }
}

file.addEventListener('change', () => {
  const selected = file.files[0];
  file.value = '';
  if (!selected) return;
  stopCamera();
  report('Abrindo foto…');
  loadPhoto(selected, 'Foto da galeria');
});

editor.addEventListener('change', event => {
  showingOriginal = false;
  render(true);
  if (!image) return;
  if (cameraRail.contains(event.target) || aspectOptions.contains(event.target)) {
    selectors.refresh(image, false, aspectOptions.querySelector(':checked').value);
  }
  queueExport();
});

compare.addEventListener('click', () => {
  showingOriginal = !showingOriginal;
  render();
});

function download(current) {
  const url = URL.createObjectURL(current);
  const link = document.createElement('a');
  link.href = url;
  link.download = current.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

save.addEventListener('click', () => {
  if (result) download(result);
});

share.addEventListener('click', async () => {
  const current = result;
  if (!current) return;
  try {
    if (navigator.canShare?.({ files: [current] })) {
      await navigator.share({ files: [current] });
      return;
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
  }
  download(current);
  report('Baixamos a foto para você compartilhar pelo aplicativo que preferir.');
});

loadPhoto(fetch(`${import.meta.env.BASE_URL}praia.png`).then(response => {
  if (!response.ok) throw new Error('Foto de demonstração indisponível');
  return response.blob();
}), 'Foto de demonstração', true);
