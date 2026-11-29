import './styles.css';
import './camera-skins.css';
import './camera-body.css';
import './carousel.css';
import { compose, encodePhoto, loadSignature } from './composition.js';
import { playCameraIntro } from './camera-intro.js';
import { createSelectors } from './selectors.js';

const elements = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map(element => [element.id, element]),
);
const { gallery, file, status, mode, screen, photo, viewfinder,
  shutter, cancel, compare, save, share, rotate, mirror } = elements;
const editor = elements['edit-controls'];
const capture = elements['capture-controls'];
const switchCamera = elements['switch-camera'];
const flashCamera = elements['flash-camera'];
const { exposure } = elements;
const exposureValue = elements['exposure-value'];
const shutterLabel = elements['shutter-label'];
const cameraRail = elements['camera-options'];
const aspectOptions = elements['aspect-options'];
const signaturePosition = elements['signature-position'];
const signatureDate = elements['signature-date'];
const selectors = createSelectors(cameraRail, elements['frame-options']);
const galleryToast = elements['gallery-toast'];

playCameraIntro();

let image;
let photoDate = '';
let label = '';
let showingOriginal = false;
let stream;
let facingMode = 'environment';
let flashMode = 'off';
let cameraRequest = 0;
let photoRequest = 0;
let exportRequest = 0;
let exportTimer;
let result;
let previewMotion;
let revealMotion;
let turns = 0;
let mirrored = false;
let panX = .5;
let panY = .5;
let travel;
let drag;
let dragFrame;
let galleryToastTimer;
let shutterMotion;
const panHint = elements['pan-hint'];

const signatureReady = loadSignature().catch(() => {}).then(() => {
  if (!image || !viewfinder.hidden) return;
  render();
  refreshSelectors();
});

function report(message = '') {
  status.textContent = message;
}

function photoLayout() {
  return {
    turns, mirrored, panX, panY, aspect: aspectOptions.querySelector(':checked').value,
    position: signaturePosition.querySelector(':checked').value,
    date: signatureDate.checked ? photoDate : '',
  };
}

function refreshSelectors() {
  selectors.refresh(image, photoLayout());
}

function render(animate = false) {
  if (!image) return;
  const layout = photoLayout();
  travel = compose(photo, image, {
    filter: selectors.filter, frame: selectors.frame,
    ...(showingOriginal ? {} : layout),
    original: showingOriginal, maxEdge: 900,
  });
  const canPan = !showingOriginal && layout.aspect === 'landscape'
    && Math.max(travel.travelX, travel.travelY) > .5;
  photo.classList.toggle('can-pan', canPan);
  photo.tabIndex = canPan ? 0 : -1;
  panHint.hidden = !canPan;
  if (canPan) photo.setAttribute('aria-describedby', panHint.id);
  else photo.removeAttribute('aria-describedby');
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

function invalidateExport() {
  const request = ++exportRequest;
  clearTimeout(exportTimer);
  result = null;
  save.disabled = share.disabled = true;
  return request;
}

function queueExport() {
  const request = invalidateExport();
  exportTimer = setTimeout(async () => {
    const canvas = document.createElement('canvas');
    try {
      await signatureReady;
      if (request !== exportRequest) return;
      compose(canvas, image, {
        filter: selectors.filter, frame: selectors.frame,
        ...photoLayout(), original: false, maxEdge: 4000,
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

function releaseCamera() {
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  viewfinder.srcObject = null;
  flashMode = 'off';
  flashCamera.setAttribute('aria-pressed', 'false');
  flashCamera.disabled = switchCamera.disabled = true;
  document.body.classList.remove('screen-flash');
}

function stopCamera() {
  cameraRequest++;
  releaseCamera();
  viewfinder.hidden = capture.hidden = true;
  photo.hidden = editor.hidden = false;
  shutter.disabled = false;
  shutterLabel.textContent = 'Abrir câmera';
  mode.textContent = label || 'Prévia';
  render();
}

function setImage(bitmap, newLabel) {
  revealMotion?.cancel();
  stopCamera();
  image?.close();
  image = bitmap;
  photoDate = new Intl.DateTimeFormat('pt-BR').format(new Date());
  label = newLabel;
  showingOriginal = false;
  turns = 0;
  mirrored = false;
  panX = panY = .5;
  mirror.setAttribute('aria-pressed', 'false');
  rotate.disabled = mirror.disabled = false;
  compare.disabled = false;
  render(newLabel === 'Foto da galeria');
  refreshSelectors();
  queueExport();
}

function revealPolaroid() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  previewMotion?.cancel();
  const actions = editor.querySelector('.export-icons');
  const visor = photo.parentElement;
  const bounds = photo.getBoundingClientRect();
  const scale = Math.min(bounds.width / photo.width, bounds.height / photo.height);
  const stage = document.createElement('div');
  stage.className = 'print-stage';
  stage.setAttribute('aria-hidden', 'true');
  stage.style.width = `${photo.width * scale}px`;
  stage.style.height = `${photo.height * scale}px`;
  const mask = document.createElement('div');
  mask.className = 'print-feed';
  const paper = document.createElement('div');
  paper.className = 'print-paper';
  const print = document.createElement('canvas');
  print.width = photo.width;
  print.height = photo.height;
  print.getContext('2d').drawImage(photo, 0, 0);
  const slot = document.createElement('div');
  slot.className = 'print-slot';
  paper.append(print);
  mask.append(paper);
  stage.append(mask, slot);
  visor.append(stage);

  screen.classList.add('is-developing');
  actions.classList.add('is-waiting');
  actions.inert = true;
  const duration = 1540;
  const feed = paper.animate([
    { offset: 0, translate: '0 -100%' },
    { offset: .14, translate: '0 -83%' },
    { offset: .21, translate: '0 -83%' },
    { offset: .40, translate: '0 -43%' },
    { offset: .46, translate: '0 -43%' },
    { offset: .64, translate: '0 0' },
    { offset: 1, translate: '0 0' },
  ], { duration, fill: 'both' });
  const slotMotion = slot.animate([
    { offset: 0, opacity: 1 }, { offset: .62, opacity: 1 },
    { offset: .78, opacity: 0 }, { offset: 1, opacity: 0 },
  ], { duration, fill: 'both' });
  const motion = print.animate([
    { offset: 0, opacity: 0, filter: 'brightness(1.22) saturate(.4)' },
    { offset: .55, opacity: .04, filter: 'brightness(1.22) saturate(.4)' },
    { offset: .76, opacity: .62, filter: 'brightness(1.1) saturate(.7)' },
    { offset: 1, opacity: 1, filter: 'brightness(1) saturate(1)' },
  ], { duration, fill: 'both' });
  revealMotion = motion;
  const reset = reveal => {
    feed.cancel();
    slotMotion.cancel();
    stage.remove();
    if (revealMotion !== motion) return;
    revealMotion = undefined;
    screen.classList.remove('is-developing');
    actions.classList.remove('is-waiting');
    actions.inert = false;
    if (reveal) {
      actions.animate([
        { opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 180, easing: 'ease-out' });
    }
  };
  motion.finished.then(() => reset(true), () => reset(false));
}

function revealScreen() {
  screen.scrollIntoView({ block: 'nearest' });
}

async function openCamera(requestedFacing = facingMode, switching = false) {
  if (!navigator.mediaDevices?.getUserMedia) {
    report('Câmera indisponível neste endereço ou navegador. Escolha uma foto da galeria.');
    return;
  }
  photoRequest++;
  const request = ++cameraRequest;
  const previousFacing = facingMode;
  releaseCamera();
  shutter.disabled = true;
  shutterLabel.textContent = 'Tirar foto';
  mode.textContent = 'Câmera ao vivo';
  photo.hidden = editor.hidden = true;
  viewfinder.hidden = capture.hidden = false;
  report('Aguardando acesso à câmera.');
  revealScreen();

  try {
    const opened = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: switching ? { exact: requestedFacing } : { ideal: requestedFacing },
        width: { ideal: 1920 }, height: { ideal: 1080 },
      },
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
    facingMode = opened.getVideoTracks()[0].getSettings().facingMode ?? requestedFacing;
    shutter.disabled = switchCamera.disabled = flashCamera.disabled = false;
    report();
  } catch {
    if (request !== cameraRequest) return;
    if (switching) {
      const recovery = openCamera(previousFacing);
      const recoveryRequest = cameraRequest;
      await recovery;
      if (cameraRequest === recoveryRequest && stream) report('A outra câmera não está disponível.');
      return;
    }
    stopCamera();
    report('Não foi possível abrir a câmera. Escolha uma foto da galeria.');
  }
}

switchCamera.addEventListener('click', () => {
  openCamera(facingMode === 'user' ? 'environment' : 'user', true);
});

function exposureBrightness() {
  return 2 ** Number(exposure.value);
}

exposure.addEventListener('input', () => {
  exposureValue.value = Number(exposure.value).toLocaleString('pt-BR') + ' EV';
  viewfinder.style.filter = `brightness(${exposureBrightness()})`;
});

flashCamera.addEventListener('click', async () => {
  const track = stream?.getVideoTracks()[0];
  if (!track) return;
  const request = cameraRequest;
  const enable = flashMode === 'off';
  const waiting = enable ? Boolean(track.getCapabilities?.().torch) : flashMode === 'torch';
  if (waiting) {
    flashCamera.disabled = shutter.disabled = true;
    try {
      await track.applyConstraints({ ...track.getConstraints(), torch: { exact: enable } });
      if (request !== cameraRequest) return;
      flashMode = enable ? 'torch' : 'off';
      report();
    } catch {
      if (request !== cameraRequest) return;
      if (enable) flashMode = 'screen';
      else report('Não foi possível desligar o flash físico. Feche a câmera para desligá-lo.');
    } finally {
      if (request === cameraRequest) flashCamera.disabled = shutter.disabled = false;
    }
  } else {
    flashMode = enable ? 'screen' : 'off';
  }
  if (flashMode === 'screen') report('Flash de tela ligado para o próximo disparo.');
  else if (!waiting) report();
  flashCamera.setAttribute('aria-pressed', String(flashMode !== 'off'));
});

shutter.addEventListener('click', async () => {
  const animateShutter = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (animateShutter) {
    shutterMotion?.cancel();
    shutterMotion = shutter.animate([
      { scale: '1' }, { scale: '.84', offset: .34 }, { scale: '1.06', offset: .72 }, { scale: '1' },
    ], { duration: 270, easing: 'ease-out' });
  }
  if (viewfinder.hidden) {
    await openCamera();
    return;
  }
  const request = cameraRequest;
  shutter.disabled = true;
  const canvas = document.createElement('canvas');
  try {
    if (flashMode === 'screen') {
      document.body.classList.add('screen-flash');
      await new Promise(resolve => setTimeout(resolve, 230));
      if (request !== cameraRequest) return;
    }
    canvas.width = viewfinder.videoWidth;
    canvas.height = viewfinder.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(viewfinder, 0, 0);
    context.fillStyle = `rgba(0,0,0,${1 - exposureBrightness()})`;
    context.fillRect(0, 0, canvas.width, canvas.height);
    document.body.classList.remove('screen-flash');
    const bitmap = await createImageBitmap(canvas);
    if (request !== cameraRequest) {
      bitmap.close();
      return;
    }
    photoRequest++;
    setImage(bitmap, 'Foto capturada');
    if (animateShutter) revealPolaroid();
    report();
  } catch {
    if (request !== cameraRequest) return;
    document.body.classList.remove('screen-flash');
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
    if (!isDemo) {
      galleryToast.textContent = 'Foto da galeria pronta para editar';
      galleryToastTimer = setTimeout(() => { galleryToast.textContent = ''; }, 3200);
      revealScreen();
    }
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
  clearTimeout(galleryToastTimer);
  galleryToast.textContent = '';
  stopCamera();
  report('Abrindo foto…');
  loadPhoto(selected, 'Foto da galeria');
});

editor.addEventListener('change', event => {
  if (cameraRail.contains(event.target)) {
    const device = elements.device;
    device.dataset.camera = selectors.filter;
    elements['camera-model'].textContent = selectors.cameraName;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      screen.animate([{ opacity: .65, scale: '.985' }, { opacity: 1, scale: '1' }],
        { duration: 240, easing: 'ease-out' });
    }
  }
  if (aspectOptions.contains(event.target)) panX = panY = .5;
  showingOriginal = false;
  render(true);
  if (!image) return;
  if (cameraRail.contains(event.target) || aspectOptions.contains(event.target)
      || signaturePosition.contains(event.target) || event.target === signatureDate) {
    refreshSelectors();
  }
  queueExport();
});

compare.addEventListener('click', () => {
  showingOriginal = !showingOriginal;
  render();
});

rotate.addEventListener('click', () => {
  turns = (turns + 1) % 4;
  panX = panY = .5;
  showingOriginal = false;
  render(true);
  refreshSelectors();
  queueExport();
});

mirror.addEventListener('click', () => {
  mirrored = !mirrored;
  panX = 1 - panX;
  mirror.setAttribute('aria-pressed', String(mirrored));
  showingOriginal = false;
  render(true);
  refreshSelectors();
  queueExport();
});

const clampPan = value => Math.max(0, Math.min(1, value));

photo.addEventListener('pointerdown', event => {
  if (drag || event.button !== 0 || !photo.classList.contains('can-pan')) return;
  previewMotion?.cancel();
  const bounds = photo.getBoundingClientRect();
  const scale = Math.min(bounds.width / photo.width, bounds.height / photo.height);
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY, panX, panY,
    width: travel.travelX * scale, height: travel.travelY * scale, changed: false,
  };
  photo.setPointerCapture(event.pointerId);
});

photo.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const x = drag.width > .5 ? clampPan(drag.panX - (event.clientX - drag.x) / drag.width) : panX;
  const y = drag.height > .5 ? clampPan(drag.panY - (event.clientY - drag.y) / drag.height) : panY;
  if (x === panX && y === panY) return;
  if (!drag.changed) invalidateExport();
  drag.changed = true;
  panX = x;
  panY = y;
  if (dragFrame) return;
  dragFrame = requestAnimationFrame(() => {
    dragFrame = undefined;
    render();
  });
});

photo.addEventListener('lostpointercapture', event => {
  if (drag?.id !== event.pointerId) return;
  const changed = drag.changed;
  drag = undefined;
  if (!changed) return;
  if (dragFrame) {
    cancelAnimationFrame(dragFrame);
    dragFrame = undefined;
    render();
  }
  refreshSelectors();
  queueExport();
});

photo.addEventListener('keydown', event => {
  const direction = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
  if (!direction || !photo.classList.contains('can-pan')) return;
  const [x, y] = direction;
  if ((x && travel.travelX <= .5) || (y && travel.travelY <= .5)) return;
  event.preventDefault();
  if (x) panX = clampPan(panX + x * .06);
  if (y) panY = clampPan(panY + y * .06);
  render();
  refreshSelectors();
  queueExport();
});

function download(current) {
  const url = URL.createObjectURL(current);
  const link = document.createElement('a');
  link.href = url;
  link.download = current.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function savePhoto() {
  if (result) download(result);
}

async function sharePhoto() {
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
}

save.addEventListener('click', savePhoto);
share.addEventListener('click', sharePhoto);

loadPhoto(fetch(`${import.meta.env.BASE_URL}praia.png`).then(response => {
  if (!response.ok) throw new Error('Foto de demonstração indisponível');
  return response.blob();
}), 'Foto de demonstração', true);
