import { createPhotoEditor } from './photo-editor.js';
import { launchDateLabel, vipUrl } from './launch.js';
import './styles.css';
import './camera-skins.css';
import './camera-body.css';
import './carousel.css';
import './camera-dock.css';
import './result-panel.css';
import { compose, encodePhoto, frames, loadSignature } from './composition.js';
import { createSelectors } from './selectors.js';
import { cameras, defaultGrainStrength } from './treatments.js';
import { canRecordVideo, renderRecording, startFilteredRecording, startStreamRecording } from './video-recording.js';
import { boothCrop, boothLayouts, drawCameraFrame, focusCamera, makeBoothPhoto } from './camera-capture.js';

const elements = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map(element => [element.id, element]),
);
const { gallery, file, status, mode, screen, photo, viewfinder,
  shutter, cancel, compare, save, share, rotate, mirror } = elements;
const editor = elements['edit-controls'];
if (launchDateLabel) {
  for (const date of document.querySelectorAll('[data-launch-date]')) {
    date.textContent = 'Lançamento · ' + launchDateLabel;
    date.hidden = false;
  }
}
if (vipUrl) {
  elements['launch-vip'].href = vipUrl;
  elements['launch-vip'].hidden = false;
}
const cameraBody = elements['camera-body'];
const videoMode = elements['video-mode'];
const videoFilter = elements['video-filter'];
const videoFrame = elements['video-frame'];
const videoResult = elements['video-result'];
const recordedVideo = elements['recorded-video'];
const downloadVideo = elements['download-video'];
const recordedFilter = elements['recorded-filter'];
const recordedFrame = elements['recorded-frame'];
const applyVideoStyle = elements['apply-video-style'];
const videoEditStatus = elements['video-edit-status'];
let rawVideo;
let videoStyleSettings;
let videoRender;
let recording;
let videoUrl;
const cameraViewport = elements['camera-viewport'];
const resultPanel = elements['result-panel'];
const resultViewport = elements['result-viewport'];
const storyShare = elements['share-story'];
const storyStatus = elements['story-status'];
const capture = elements['capture-controls'];
const dock = elements['camera-dock'];
const switchCamera = elements['switch-camera'];
const flashCamera = elements['flash-camera'];
const { exposure, grain } = elements;
const grainValue = elements['grain-value'];
grain.value = String(defaultGrainStrength * 100);
grainValue.value = grain.value + '%';
const exposureValue = elements['exposure-value'];
const livePhoto = elements['live-photo'];
const liveFilter = elements['live-filter'];
const zoomInput = elements['photo-zoom'];
const zoomTools = elements['zoom-tools'];
const booth = elements.booth;
for (const [value, { count, columns, name }] of Object.entries({
  off: { count: 1, columns: 1, name: 'Foto única' }, ...boothLayouts,
})) {
  const card = document.createElement('label');
  card.className = 'booth-card';
  const input = document.createElement('input');
  Object.assign(input, { type: 'radio', name: 'booth-layout', value, checked: value === 'off' });
  const preview = document.createElement('span');
  preview.className = 'booth-preview';
  preview.style.setProperty('--columns', columns);
  preview.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < count; index++) preview.append(document.createElement('i'));
  card.append(input, preview, name);
  booth.append(card);
}
const boothChoice = () => booth.querySelector(':checked').value;
const layoutEditStatus = elements['layout-edit-status'];
for (const [value, name] of cameras) liveFilter.add(new Option(name, value));
const shutterLabel = elements['shutter-label'];
const cameraRail = elements['camera-options'];
const frameRail = elements['frame-options'];
const aspectOptions = elements['aspect-options'];
const signatureDate = elements['signature-date'];
const selectors = createSelectors(cameraRail, frameRail);
for (const [value, name] of cameras) {
  videoFilter.add(new Option(name, value));
  recordedFilter.add(new Option(name, value));
}
for (const { id, name } of frames) {
  videoFrame.add(new Option(name, id));
  recordedFrame.add(new Option(name, id));
}
videoFilter.value = selectors.filter;
videoFrame.value = selectors.frame;
videoFilter.addEventListener('change', () => selectors.selectFilter(videoFilter.value));
videoFrame.addEventListener('change', () => selectors.selectFrame(videoFrame.value));
elements['selected-frame'].textContent = selectors.frameName;
const galleryToast = elements['gallery-toast'];


let image;
let photoDate = '';
let label = '';
let showingOriginal = false;
let stream;
let facingMode = 'environment';
let flashMode = 'off';
const layoutPhotos = [];
let editableLayout;
let capturedPhotos = [];
let pendingLayoutSlot;
let capturedCrops = [];
let cropIndex = 0;
let swappingLayoutPhoto = false;
const layoutSwap = elements['layout-swap'];
const layoutSwapHint = elements['layout-swap-hint'];
let layoutDrag;
const layoutEditor = elements['layout-editor'];
const layoutPreview = elements['layout-crop-preview'];
const layoutZoom = elements['layout-zoom'];
const liveSource = document.createElement('canvas');
let captureEV = '0';
let editEV = '0';
const printTray = elements['camera-print'];
let liveFrame;
let liveSwipe;
let focusRequest = 0;
let focusTimer;
const focusIndicator = elements['tap-focus'];
let zoom = 1;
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
const cropPointers = new Map();
let pinch;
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
    turns, mirrored, panX, panY, zoom, aspect: aspectOptions.querySelector(':checked').value,
    date: signatureDate.checked ? photoDate : '', exposureEV: Number(editEV),
    grainStrength: Number(grain.value) / 100, adjustments: photoEditor.read(),
  };
}

function photoSource(maxCellWidth) {
  return editableLayout
    ? makeBoothPhoto(editableLayout.photos, editableLayout.layout, editableLayout.crops, maxCellWidth)
    : capturedPhotos[0] ?? image;
}

function refreshSelectors() {
  selectors.refresh(photoSource(210), photoLayout());
}

function render(animate = false) {
  if (!image) return;
  const layout = photoLayout();
  travel = compose(photo, showingOriginal ? image : photoSource(640), {
    filter: selectors.filter, frame: selectors.frame,
    ...(showingOriginal ? {} : layout),
    original: showingOriginal, maxEdge: 900,
  });
  const canCrop = !showingOriginal && layout.aspect !== 'native';
  zoomTools.hidden = !canCrop;
  photo.classList.toggle('can-crop', canCrop);
  const canPan = canCrop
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
  if (!resultPanel.hidden && viewfinder.hidden) {
    const scale = Math.min(1, 420 / Math.max(photo.width, photo.height));
    livePhoto.width = Math.max(1, Math.round(photo.width * scale));
    livePhoto.height = Math.max(1, Math.round(photo.height * scale));
    livePhoto.getContext('2d', { alpha: false }).drawImage(photo, 0, 0, livePhoto.width, livePhoto.height);
    livePhoto.hidden = false;
  }
}

function invalidateExport() {
  const request = ++exportRequest;
  clearTimeout(exportTimer);
  result = null;
  save.disabled = share.disabled = true;
  storyShare.setAttribute('aria-disabled', 'true');
  return request;
}

function queueExport() {
  const request = invalidateExport();
  exportTimer = setTimeout(async () => {
    const canvas = document.createElement('canvas');
    try {
      await signatureReady;
      if (request !== exportRequest) return;
      compose(canvas, photoSource(), {
        filter: selectors.filter, frame: selectors.frame,
        ...photoLayout(), original: false, maxEdge: 4000,
      });
      const encoded = await encodePhoto(canvas);
      if (request !== exportRequest) return;
      result = encoded;
      save.disabled = share.disabled = false;
      storyShare.setAttribute('aria-disabled', 'false');
    } catch {
      if (request === exportRequest) report('Não foi possível preparar a foto para salvar.');
    } finally {
      canvas.width = canvas.height = 1;
    }
  }, 100);
}

function releaseCamera() {
  const pending = recording;
  recording = undefined;
  pending?.stop();
  setRecordingControls(false);
  cancelAnimationFrame(liveFrame);
  livePhoto.hidden = true;
  focusRequest++;
  clearTimeout(focusTimer);
  focusIndicator.hidden = true;
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  viewfinder.srcObject = null;
  flashMode = 'off';
  flashCamera.setAttribute('aria-pressed', 'false');
  flashCamera.disabled = switchCamera.disabled = true;
  liveFilter.disabled = true;
}

function stopCamera() {
  cameraRequest++;
  releaseCamera();
  booth.disabled = exposure.disabled = false;
  layoutPhotos.length = 0;
  liveFilter.disabled = false;
  viewfinder.hidden = capture.hidden = true;
  syncCameraDock();
  syncExposure(editEV);
  updateLayoutSlots();
  photo.hidden = editor.hidden = false;
  shutter.disabled = false;
  updateBoothLabel();
  mode.textContent = label || 'Prévia';
  setResultMode(!resultPanel.hidden);
  if (resultPanel.hidden) capture.before(dock);
  else resultPanel.after(dock);
  render();
}

function setImage(bitmap, newLabel, montage) {
  revealMotion?.cancel();
  editEV = '0';
  photoEditor.reset();
  stopCamera();
  for (const previous of capturedPhotos) if (previous !== image) previous?.close?.();
  image?.close?.();
  image = bitmap;
  pendingLayoutSlot = undefined;
  capturedPhotos = montage?.photos ?? [image];
  capturedCrops = capturedPhotos.map(() => ({ x: .5, y: .5, zoom: 1 }));
  setLayoutEditor(montage);
  layoutEditStatus.hidden = true;
  if (!montage) booth.querySelector('[value=off]').checked = true;
  photoDate = new Intl.DateTimeFormat('pt-BR').format(new Date());
  label = newLabel;
  resultPanel.hidden = newLabel === 'Foto de demonstração';
  storyStatus.hidden = true;
  storyStatus.textContent = '';
  if (resultPanel.hidden) {
    cameraViewport.prepend(photo);
    capture.before(dock);
  } else {
    resultViewport.append(photo);
    resultPanel.after(dock);
  }
  showingOriginal = false;
  turns = 0;
  mirrored = false;
  panX = panY = .5;
  zoom = 1;
  zoomInput.value = '1';
  mirror.setAttribute('aria-pressed', 'false');
  rotate.disabled = mirror.disabled = false;
  compare.disabled = false;
  render(newLabel === 'Foto da galeria');
  refreshSelectors();
  queueExport();
}

async function revealPolaroid() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    revealResult();
    return;
  }
  const printedImage = image;
  const paperWindow = elements['camera-paper-window'];
  const print = document.createElement('canvas');
  print.width = photo.width;
  print.height = photo.height;
  print.getContext('2d').drawImage(photo, 0, 0);
  print.className = 'camera-paper';
  paperWindow.replaceChildren(print);
  print.style.setProperty('--paper-ratio', print.width + ' / ' + print.height);
  editor.hidden = true;
  setResultMode(false);
  printTray.hidden = false;
  cameraBody.inert = true;
  elements.device.classList.add('is-printing');
  printTray.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  let overlay;
  let motion = print.animate([
    { offset: 0, translate: '0 -100%', filter: 'contrast(0) brightness(1.96)' },
    { offset: .28, translate: '0 -78%', filter: 'contrast(.04) brightness(1.9)' },
    { offset: .41, translate: '0 -78%', filter: 'contrast(.08) brightness(1.82)' },
    { offset: 1, translate: '0 0', filter: 'contrast(.18) brightness(1.68)' },
  ], { duration: 1050, easing: 'ease-in-out', fill: 'both' });
  revealMotion = motion;
  try {
    await motion.finished;
    if (printedImage !== image || !viewfinder.hidden) return;
    const bounds = print.getBoundingClientRect();
    if (bounds.width && bounds.height) {
      overlay = document.createElement('div');
      overlay.className = 'polaroid-overlay';
      overlay.setAttribute('aria-hidden', 'true');
      document.body.append(overlay);
      overlay.append(print);
      Object.assign(print.style, {
        width: bounds.width + 'px', height: bounds.height + 'px',
        left: bounds.left + 'px', top: bounds.top + 'px',
      });
      print.style.filter = 'contrast(.18) brightness(1.68)';
      motion.cancel();
      const viewport = document.documentElement;
      const availableHeight = Math.min(viewport.clientHeight * .66, 620);
      const availableWidth = Math.min(viewport.clientWidth - 24, 650);
      const scale = Math.min(availableWidth / bounds.width, availableHeight / bounds.height);
      const x = (viewport.clientWidth - bounds.width) / 2 - bounds.left;
      const y = 16 + (availableHeight - bounds.height) / 2 - bounds.top;
      overlay.animate([{ backgroundColor: 'transparent' }, { backgroundColor: '#111210' }],
        { duration: 560, fill: 'both' });
      motion = print.animate([
        { offset: 0, transform: 'translate(0, 0) scale(1)', filter: 'contrast(.18) brightness(1.68)' },
        { offset: .22, transform: 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')', filter: 'contrast(.3) brightness(1.5)' },
        { offset: 1, transform: 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')', filter: 'contrast(1) brightness(1)' },
      ], { duration: 2950, easing: 'cubic-bezier(.2,.74,.22,1)', fill: 'both' });
      revealMotion = motion;
      await motion.finished;
    }
  } catch {
    return;
  } finally {
    overlay?.remove();
    if (revealMotion === motion) {
      revealMotion = undefined;
      printTray.hidden = true;
      cameraBody.inert = false;
      paperWindow.replaceChildren();
      elements.device.classList.remove('is-printing');
      editor.hidden = !viewfinder.hidden;
      setResultMode(viewfinder.hidden && !resultPanel.hidden);
    }
  }
  if (printedImage === image && viewfinder.hidden) revealResult();
}

const immersiveCamera = matchMedia('(max-width: 560px), (hover: none) and (max-height: 560px)');

function revealScreen() {
  if (immersiveCamera.matches) return;
  screen.scrollIntoView({ block: 'nearest' });
}

function setResultMode(active) {
  cameraBody.hidden = active;
  document.body.classList.toggle('polaroid-result-open', active);
  syncCameraDock();
}

function revealResult() {
  setResultMode(true);
  elements['result-title'].focus({ preventScroll: true });
  resultPanel.scrollIntoView({ block: 'start', behavior: 'instant' });
}

elements.retake.addEventListener('click', () => openCamera());

function paintViewfinder() {
  if (viewfinder.hidden || viewfinder.readyState < 2 || !viewfinder.videoWidth) return;
  const filming = isVideoMode();
  const size = filming ? 540 : immersiveCamera.matches ? 960 : 640;
  drawCameraFrame(liveSource, viewfinder, exposureBrightness(), size);
  const { aspect, grainStrength, adjustments } = photoLayout();
  compose(livePhoto, liveSource, {
    aspect, grainStrength: filming ? grainStrength : 0, adjustments, filter: selectors.filter, frame: selectors.frame, maxEdge: size,
    showFrame: filming || !immersiveCamera.matches,
  });
  livePhoto.hidden = false;
  recording?.writeFrame();
}

function startLivePreview(request) {
  let last = -Infinity;
  function draw(now) {
    if (request !== cameraRequest) return;
    if (now - last >= (recording ? 48 : 80)) {
      paintViewfinder();
      last = now;
    }
    liveFrame = requestAnimationFrame(draw);
  }
  liveFilter.value = selectors.filter;
  liveFrame = requestAnimationFrame(draw);
}

liveFilter.addEventListener('change', () => selectors.selectFilter(liveFilter.value));
livePhoto.addEventListener('pointerdown', event => {
  if (viewfinder.hidden) return;
  liveSwipe = { x: event.clientX, y: event.clientY };
  livePhoto.setPointerCapture(event.pointerId);
});
livePhoto.addEventListener('pointerup', event => {
  if (viewfinder.hidden || !liveSwipe) return;
  const delta = event.clientX - liveSwipe.x;
  const vertical = event.clientY - liveSwipe.y;
  liveSwipe = undefined;
  if (Math.hypot(delta, vertical) < 12) {
    focusAt(event.clientX, event.clientY);
    return;
  }
  if (Math.abs(vertical) > Math.abs(delta)) return;
  const next = liveFilter.selectedIndex + (delta < 0 ? 1 : -1);
  if (Math.abs(delta) < 35 || next < 0 || next >= liveFilter.length || liveFilter.disabled) return;
  liveFilter.selectedIndex = next;
  selectors.selectFilter(liveFilter.value);
});
livePhoto.addEventListener('pointercancel', () => { liveSwipe = undefined; });
livePhoto.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  const rect = livePhoto.getBoundingClientRect();
  focusAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
});

async function focusAt(clientX, clientY) {
  const track = stream?.getVideoTracks()[0];
  if (!track || viewfinder.hidden) return;
  const request = ++focusRequest;
  const rect = livePhoto.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const fit = immersiveCamera.matches && !isVideoMode() ? Math.max : Math.min;
  const scale = fit(rect.width / livePhoto.width, rect.height / livePhoto.height);
  const width = livePhoto.width * scale;
  const height = livePhoto.height * scale;
  const normalized = (position, container, content) => Math.max(0, Math.min(1, .5 + (position - container / 2) / content));
  focusIndicator.style.left = x + 'px';
  focusIndicator.style.top = y + 'px';
  focusIndicator.hidden = false;
  focusIndicator.dataset.state = 'pending';
  clearTimeout(focusTimer);
  const focused = await focusCamera(track, { x: normalized(x, rect.width, width), y: normalized(y, rect.height, height) });
  if (request !== focusRequest) return;
  focusIndicator.dataset.state = focused ? 'ready' : 'auto';
  if (!focused) report('O foco é controlado automaticamente pelo aparelho.');
  focusTimer = setTimeout(() => { focusIndicator.hidden = true; }, 1000);
}

function updateLayoutSlots() {
  const layout = boothLayouts[boothChoice()];
  const panel = elements['layout-progress'];
  const slots = elements['layout-slots'];
  panel.hidden = !layout || viewfinder.hidden || isVideoMode() || pendingLayoutSlot !== undefined;
  slots.replaceChildren();
  if (panel.hidden) return;
  slots.style.setProperty('--columns', layout.columns);
  const remaining = layout.count - layoutPhotos.length;
  elements['layout-status'].textContent = layoutPhotos.length === 0
    ? 'Toque no disparador para tirar a primeira foto.'
    : remaining === 1 ? 'Falta 1 foto.' : 'Faltam ' + remaining + ' fotos.';
  for (let index = 0; index < layout.count; index++) {
    const slot = document.createElement('div');
    slot.className = 'layout-slot';
    const source = layoutPhotos[index];
    if (source) {
      const thumbnail = document.createElement('canvas');
      compose(thumbnail, source, { filter: selectors.filter, frame: selectors.frame, maxEdge: 110 });
      thumbnail.setAttribute('aria-label', 'Foto ' + (index + 1) + ' capturada');
      slot.append(thumbnail);
    } else {
      slot.textContent = String(index + 1);
      if (index === layoutPhotos.length) slot.setAttribute('aria-current', 'step');
    }
    slots.append(slot);
  }
}

function updateBoothLabel() {
  const layout = boothLayouts[boothChoice()];
  elements['video-options'].hidden = !isVideoMode() || viewfinder.hidden;
  videoMode.disabled = Boolean(recording) || pendingLayoutSlot !== undefined;
  shutterLabel.textContent = viewfinder.hidden ? 'Abrir câmera' : isVideoMode()
    ? (recording ? 'Parar gravação' : 'Gravar vídeo') : pendingLayoutSlot !== undefined
      ? 'Foto para o espaço ' + (pendingLayoutSlot + 1) : layout
    ? 'Foto ' + Math.min(layout.count, layoutPhotos.length + 1) + ' de ' + layout.count
    : 'Tirar foto';
  updateLayoutSlots();
}

booth.addEventListener('change', () => {
  if (editor.hidden || resultPanel.hidden || !image) {
    updateBoothLabel();
    return;
  }
  const layout = boothLayouts[boothChoice()];
  setLayoutEditor(layout && { layout });
  showingOriginal = false;
  render(true);
  refreshSelectors();
  queueExport();
  const empty = editableLayout?.photos.findIndex(photo => !photo);
  if (empty >= 0) openLayoutCamera(empty);
});

async function openCamera(requestedFacing = facingMode, switching = false, auto = false) {
  if (!navigator.mediaDevices?.getUserMedia) {
    showCameraFallback();
    return;
  }
  cameraFallback.hidden = true;
  if (!switching && pendingLayoutSlot === undefined) booth.querySelector('[value=off]').checked = true;
  photoRequest++;
  const request = ++cameraRequest;
  const previousFacing = facingMode;
  releaseCamera();
  shutter.disabled = true;
  mode.textContent = 'Câmera ao vivo';
  photo.hidden = editor.hidden = true;
  setResultMode(false);
  viewfinder.hidden = capture.hidden = false;
  syncCameraDock();
  syncExposure(captureEV);
  cameraViewport.dataset.frame = selectors.frame;
  viewfinder.style.filter = 'brightness(' + exposureBrightness() + ')';
  capture.before(dock);
  updateBoothLabel();
  report('Aguardando acesso à câmera.');
  if (!auto) revealScreen();

  try {
    const opened = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: switching ? { exact: requestedFacing } : { ideal: requestedFacing },
        width: { ideal: 2560 }, height: { ideal: 1440 },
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
    booth.disabled = layoutPhotos.length > 0;
    liveFilter.disabled = exposure.disabled = false;
    startLivePreview(request);
    opened.getVideoTracks()[0].addEventListener('ended', () => {
      if (request !== cameraRequest) return;
      if (recording) recording.stop();
      else stopCamera();
    }, { once: true });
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
    showCameraFallback();
  }
}

switchCamera.addEventListener('click', () => {
  openCamera(facingMode === 'user' ? 'environment' : 'user', true);
});

const isVideoMode = () => videoMode.getAttribute('aria-pressed') === 'true';

function setVideoMode(active) {
  videoMode.setAttribute('aria-pressed', String(active));
  elements.device.classList.toggle('is-video-mode', active);
  if (active) elements['booth-drawer'].open = false;
  syncCameraDock();
  updateBoothLabel();
}

function setRecordingControls(active) {
  elements.device.classList.toggle('is-recording', active);
  gallery.disabled = cancel.disabled = active;
  if (stream) switchCamera.disabled = active;
  updateBoothLabel();
}

function clearVideoResult() {
  videoRender?.abort();
  videoRender = undefined;
  rawVideo = undefined;
  videoEditStatus.textContent = '';
  videoResult.hidden = true;
  syncCameraDock();
  recordedVideo.pause();
  recordedVideo.removeAttribute('src');
  recordedVideo.load();
  downloadVideo.removeAttribute('href');
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = undefined;
}

videoMode.addEventListener('click', () => {
  if (!isVideoMode() && !canRecordVideo()) {
    report('Este navegador não oferece gravação de vídeo com filtro.');
    return;
  }
  setVideoMode(!isVideoMode());
  if (isVideoMode() && viewfinder.hidden) openCamera();
});

elements['new-video'].addEventListener('click', () => {
  clearVideoResult();
  openCamera();
});

elements['back-to-photo'].addEventListener('click', () => {
  clearVideoResult();
  setVideoMode(false);
  stopCamera();
  (resultPanel.hidden ? shutter : elements.retake).focus();
});

async function beginRecording() {
  if (!canRecordVideo()) return;
  paintViewfinder();
  if (livePhoto.hidden) {
    report('Aguarde a imagem aparecer no visor antes de gravar.');
    return;
  }
  let current;
  try {
    const styled = startFilteredRecording(livePhoto);
    let source;
    try {
      source = startStreamRecording(stream);
    } catch {
      // Some devices allow a single encoder. Keep the styled clip usable.
    }
    const original = source?.finished.catch(() => undefined);
    current = {
      writeFrame: styled.writeFrame,
      stop() { styled.stop(); source?.stop(); },
    };
    recording = current;
    videoStyleSettings = photoLayout();
    setRecordingControls(true);
    mode.textContent = 'Gravando';
    report();
    const blob = await styled.finished;
    source?.stop();
    const raw = await original;
    if (recording !== current) return;
    recording = undefined;
    stopCamera();
    clearVideoResult();
    rawVideo = raw;
    recordedFilter.value = selectors.filter;
    recordedFrame.value = selectors.frame;
    recordedFilter.disabled = recordedFrame.disabled = applyVideoStyle.disabled = !rawVideo;
    if (!rawVideo) videoEditStatus.textContent = 'Este dispositivo salvou o vídeo com as escolhas da gravação.';
    showVideoBlob(blob);
    editor.hidden = dock.hidden = true;
    videoResult.hidden = false;
    elements['video-title'].focus({ preventScroll: true });
    videoResult.scrollIntoView({ block: 'start' });
  } catch {
    if (current && recording !== current) return;
    current?.stop();
    recording = undefined;
    setRecordingControls(false);
    shutter.disabled = false;
    mode.textContent = 'Câmera ao vivo';
    report('Não foi possível salvar a gravação. Tente gravar novamente.');
  }
}

function showVideoBlob(blob) {
  recordedVideo.pause();
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(blob);
  recordedVideo.src = downloadVideo.href = videoUrl;
  downloadVideo.download = 'eras-summer-archives.' + (blob.type.includes('mp4') ? 'mp4' : 'webm');
}

applyVideoStyle.addEventListener('click', async () => {
  if (!rawVideo || videoRender) return;
  const controller = new AbortController();
  videoRender = controller;
  recordedVideo.pause();
  recordedFilter.disabled = recordedFrame.disabled = applyVideoStyle.disabled = true;
  videoEditStatus.textContent = 'Aplicando ao vídeo…';
  const filter = recordedFilter.value;
  const frame = recordedFrame.value;
  const input = document.createElement('canvas');
  try {
    const blob = await renderRecording(rawVideo, (canvas, video) => {
      drawCameraFrame(input, video, 1, 540);
      compose(canvas, input, {
        ...videoStyleSettings, filter, frame, maxEdge: 540, turns: 0, mirrored: false,
        date: '', zoom: 1, exposureEV: 0,
      });
    }, controller.signal);
    if (videoRender !== controller) return;
    showVideoBlob(blob);
    videoEditStatus.textContent = 'Edição aplicada.';
  } catch {
    if (videoRender === controller) videoEditStatus.textContent = 'Não foi possível aplicar a edição. Tente novamente.';
  } finally {
    if (videoRender === controller) {
      videoRender = undefined;
      recordedFilter.disabled = recordedFrame.disabled = applyVideoStyle.disabled = false;
    }
  }
});

function exposureBrightness() {
  return 2 ** Number(captureEV);
}

elements['reset-exposure'].addEventListener('click', () => {
  if (exposure.disabled) return;
  exposure.value = '0';
  exposure.dispatchEvent(new Event('input'));
});

function syncExposure(value) {
  exposure.value = value;
  exposureValue.value = Number(value).toLocaleString('pt-BR') + ' EV';
}

grain.addEventListener('input', () => {
  grainValue.value = grain.value + '%';
  if (!viewfinder.hidden) {
    paintViewfinder();
  } else if (image) {
    showingOriginal = false;
    render();
    queueExport();
  }
});
grain.addEventListener('change', () => { if (image) refreshSelectors(); });

exposure.addEventListener('input', () => {
  syncExposure(exposure.value);
  if (!viewfinder.hidden) {
    captureEV = exposure.value;
    viewfinder.style.filter = 'brightness(' + exposureBrightness() + ')';
  } else {
    editEV = exposure.value;
    showingOriginal = false;
    render();
    if (image) {
      refreshSelectors();
      queueExport();
    }
  }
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
  if (flashMode === 'screen') report('Flash de tela mais forte no próximo disparo.');
  else if (!waiting) report();
  flashCamera.setAttribute('aria-pressed', String(flashMode !== 'off'));
});

function captureFrame(request) {
  if (request !== cameraRequest) return;
  if (!viewfinder.videoWidth || !viewfinder.videoHeight) throw new Error('Câmera sem imagem');
  shutterFeedback();
  const canvas = document.createElement('canvas');
  drawCameraFrame(canvas, viewfinder, exposureBrightness(), 3200);
  return canvas;
}

shutter.addEventListener('click', async () => {
  dismissGuide();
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
  if (isVideoMode()) {
    if (recording) {
      shutter.disabled = true;
      recording.stop();
    } else {
      beginRecording();
    }
    return;
  }
  const request = cameraRequest;
  const controls = [shutter, switchCamera, flashCamera, exposure, liveFilter];
  controls.forEach(control => { control.disabled = true; });
  booth.disabled = videoMode.disabled = true;
  try {
    const captured = captureFrame(request);
    if (!captured || request !== cameraRequest) return;
    const bitmap = await createImageBitmap(captured);
    if (request !== cameraRequest) {
      bitmap.close();
      return;
    }
    photoRequest++;
    if (pendingLayoutSlot !== undefined) {
      fillLayoutSlot(bitmap);
      await revealPolaroid();
      return;
    }
    setImage(bitmap, 'Foto capturada');
    await revealPolaroid();
    report();
  } catch {
    if (request !== cameraRequest) return;
    controls.forEach(control => { control.disabled = false; });
    booth.disabled = layoutPhotos.length > 0;
    updateBoothLabel();
    report('Não foi possível tirar a foto. Tente novamente.');
  }
});

cancel.addEventListener('click', () => {
  pendingLayoutSlot = undefined;
  stopCamera();
  report();
  shutter.focus();
});
addEventListener('pagehide', stopCamera);
gallery.addEventListener('click', openGallery);
elements['fallback-gallery'].addEventListener('click', openGallery);

async function loadPhoto(source, newLabel, isDemo = false) {
  const request = ++photoRequest;
  try {
    const bitmap = await createImageBitmap(await source, { imageOrientation: 'from-image' });
    if (request !== photoRequest) {
      bitmap.close();
      return;
    }
    if (pendingLayoutSlot !== undefined) {
      fillLayoutSlot(bitmap);
      revealResult();
      return;
    }
    setImage(bitmap, newLabel);
    report();
    if (!isDemo) {
      galleryToast.textContent = 'Foto da galeria pronta para editar';
      galleryToastTimer = setTimeout(() => { galleryToast.textContent = ''; }, 3200);
      revealResult();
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

function updatePhotoOptions(event) {
  if (event.target === zoomInput) return;
  videoFilter.value = selectors.filter;
  videoFrame.value = selectors.frame;
  cameraViewport.dataset.frame = selectors.frame;
  elements['selected-frame'].textContent = selectors.frameName;
  if (cameraRail.contains(event.target)) {
    const device = elements.device;
    device.dataset.camera = selectors.filter;
    elements['camera-model'].textContent = selectors.cameraName;
    liveFilter.value = selectors.filter;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      screen.animate([{ opacity: .65, scale: '.985' }, { opacity: 1, scale: '1' }],
        { duration: 240, easing: 'ease-out' });
    }
  }
  if (editor.hidden) {
    paintViewfinder();
    if (cameraRail.contains(event.target) && image) refreshSelectors();
    updateLayoutSlots();
    return;
  }
  if (aspectOptions.contains(event.target)) {
    panX = panY = .5;
    zoom = 1;
    zoomInput.value = '1';
  }
  showingOriginal = false;
  render(true);
  if (!image) return;
  if (cameraRail.contains(event.target) || aspectOptions.contains(event.target)
      || event.target === signatureDate) {
    refreshSelectors();
  }
  queueExport();
}
editor.addEventListener('change', event => {
  if (!dock.contains(event.target) && !layoutEditor.contains(event.target)) updatePhotoOptions(event);
});
cameraRail.addEventListener('change', updatePhotoOptions);
frameRail.addEventListener('change', updatePhotoOptions);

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

function updateZoom(value) {
  zoom = Math.max(1, Math.min(3, value));
  zoomInput.value = String(zoom);
}

zoomInput.addEventListener('input', () => {
  updateZoom(Number(zoomInput.value));
  render();
  refreshSelectors();
  queueExport();
});

elements['reset-crop'].addEventListener('click', () => {
  panX = panY = .5;
  updateZoom(1);
  render();
  refreshSelectors();
  queueExport();
});

function cropDistance() {
  const [a, b] = cropPointers.values();
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function scheduleCropRender() {
  if (dragFrame) return;
  dragFrame = requestAnimationFrame(() => {
    dragFrame = undefined;
    render();
  });
}

photo.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !photo.classList.contains('can-crop') || cropPointers.size >= 2) return;
  cropPointers.set(event.pointerId, event);
  photo.setPointerCapture(event.pointerId);
  if (cropPointers.size === 2) {
    pinch = { distance: Math.max(1, cropDistance()), zoom, changed: Boolean(drag?.changed) };
    drag = undefined;
    return;
  }
  previewMotion?.cancel();
  const bounds = photo.getBoundingClientRect();
  const scale = Math.min(bounds.width / photo.width, bounds.height / photo.height);
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY, panX, panY,
    width: travel.travelX * scale, height: travel.travelY * scale, changed: false,
  };
});

photo.addEventListener('pointermove', event => {
  if (!cropPointers.has(event.pointerId)) return;
  cropPointers.set(event.pointerId, event);
  if (pinch && cropPointers.size === 2) {
    const before = zoom;
    updateZoom(pinch.zoom * cropDistance() / pinch.distance);
    if (zoom !== before) {
      if (!pinch.changed) invalidateExport();
      pinch.changed = true;
      scheduleCropRender();
    }
    return;
  }
  if (drag?.id !== event.pointerId) return;
  const x = drag.width > .5 ? clampPan(drag.panX - (event.clientX - drag.x) / drag.width) : panX;
  const y = drag.height > .5 ? clampPan(drag.panY - (event.clientY - drag.y) / drag.height) : panY;
  if (x === panX && y === panY) return;
  if (!drag.changed) invalidateExport();
  drag.changed = true;
  panX = x;
  panY = y;
  scheduleCropRender();
});

photo.addEventListener('lostpointercapture', event => {
  if (!cropPointers.delete(event.pointerId)) return;
  const changed = Boolean(pinch?.changed || drag?.changed);
  pinch = undefined;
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

function setLayoutEditor(montage) {
  editableLayout = montage;
  setLayoutSwap(false);
  layoutEditor.hidden = !montage;
  const choices = elements['layout-edit-choices'];
  choices.replaceChildren();
  layoutDrag = undefined;
  layoutEditStatus.hidden = true;
  if (!montage) return;
  montage.photos = Array.from({ length: montage.layout.count }, (_, index) => capturedPhotos[index] ?? null);
  montage.crops = capturedCrops;
  const missing = montage.photos.filter(photo => !photo).length;
  layoutEditStatus.hidden = !missing;
  layoutEditStatus.textContent = missing === 1 ? '1 espaço livre' : missing + ' espaços livres';
  montage.photos.forEach((source, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = (source ? 'Foto ' : '＋ Espaço ') + (index + 1);
    button.addEventListener('click', () => {
      if (swappingLayoutPhoto) {
        if (index !== cropIndex) swapLayoutPhoto(index);
        else setLayoutSwap(false);
      } else if (source) {
        selectLayoutPhoto(index);
      } else {
        openLayoutCamera(index);
      }
    });
    choices.append(button);
  });
  selectLayoutPhoto(montage.photos.findIndex(Boolean));
}

function setLayoutSwap(active) {
  swappingLayoutPhoto = active;
  layoutSwap.setAttribute('aria-pressed', String(active));
  layoutSwap.textContent = active ? 'Cancelar troca' : 'Trocar posição';
  layoutSwapHint.hidden = !active;
}

layoutSwap.addEventListener('click', () => setLayoutSwap(!swappingLayoutPhoto));

function swapLayoutPhoto(target) {
  const from = cropIndex;
  [capturedPhotos[from], capturedPhotos[target]] = [capturedPhotos[target], capturedPhotos[from]];
  [capturedCrops[from], capturedCrops[target]] = [capturedCrops[target], capturedCrops[from]];
  setLayoutEditor(editableLayout);
  selectLayoutPhoto(target);
  elements['layout-edit-choices'].children[target].focus();
  showingOriginal = false;
  render();
  refreshSelectors();
  queueExport();
}

function openLayoutCamera(index) {
  pendingLayoutSlot = index;
  openCamera();
}

function fillLayoutSlot(bitmap) {
  const index = pendingLayoutSlot;
  pendingLayoutSlot = undefined;
  capturedPhotos[index] = bitmap;
  capturedCrops[index] = { x: .5, y: .5, zoom: 1 };
  stopCamera();
  setLayoutEditor(editableLayout);
  selectLayoutPhoto(index);
  showingOriginal = false;
  render();
  refreshSelectors();
  queueExport();
}

elements['layout-remove'].addEventListener('click', () => {
  const removed = capturedPhotos[cropIndex];
  if (!removed) return;
  if (removed !== image) removed.close?.();
  capturedPhotos[cropIndex] = null;
  capturedCrops[cropIndex] = undefined;
  setLayoutEditor(editableLayout);
  showingOriginal = false;
  render();
  refreshSelectors();
  queueExport();
});

function selectLayoutPhoto(index) {
  cropIndex = index;
  [...elements['layout-edit-choices'].children].forEach((button, index) => {
    button.setAttribute('aria-pressed', String(index === cropIndex));
  });
  layoutSwap.hidden = layoutPreview.hidden = elements['layout-remove'].hidden = elements['layout-zoom-label'].hidden = index < 0;
  if (index < 0) return;
  layoutZoom.value = editableLayout.crops[index].zoom;
  drawLayoutCrop();
}

function drawLayoutCrop() {
  const source = editableLayout.photos[cropIndex];
  const crop = editableLayout.crops[cropIndex];
  layoutPreview.width = 360;
  layoutPreview.height = 241;
  layoutPreview.getContext('2d').drawImage(source, ...boothCrop(source, 360, 241, crop), 0, 0, 360, 241);
}

function applyLayoutCrop() {
  showingOriginal = false;
  drawLayoutCrop();
  render();
  queueExport();
}

layoutZoom.addEventListener('input', () => {
  editableLayout.crops[cropIndex].zoom = Number(layoutZoom.value);
  applyLayoutCrop();
});

layoutPreview.addEventListener('pointerdown', event => {
  if (event.button !== 0 || layoutDrag) return;
  const source = editableLayout.photos[cropIndex];
  const crop = editableLayout.crops[cropIndex];
  const bounds = layoutPreview.getBoundingClientRect();
  const [, , width, height] = boothCrop(source, 360, 241, crop);
  layoutDrag = { id: event.pointerId, crop, x: event.clientX, y: event.clientY,
    startX: crop.x, startY: crop.y, travelX: bounds.width * (source.width - width) / width,
    travelY: bounds.height * (source.height - height) / height,
  };
  layoutPreview.setPointerCapture(event.pointerId);
});

layoutPreview.addEventListener('pointermove', event => {
  if (layoutDrag?.id !== event.pointerId) return;
  const { crop, x, y, startX, startY, travelX, travelY } = layoutDrag;
  if (travelX > 0) crop.x = clampPan(startX - (event.clientX - x) / travelX);
  if (travelY > 0) crop.y = clampPan(startY - (event.clientY - y) / travelY);
  applyLayoutCrop();
});
layoutPreview.addEventListener('lostpointercapture', () => {
  layoutDrag = undefined;
  if (editableLayout) refreshSelectors();
});
layoutZoom.addEventListener('change', refreshSelectors);
layoutPreview.addEventListener('keydown', event => {
  const direction = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
  if (!direction) return;
  event.preventDefault();
  const crop = editableLayout.crops[cropIndex];
  crop.x = clampPan(crop.x + direction[0] * .06);
  crop.y = clampPan(crop.y + direction[1] * .06);
  applyLayoutCrop();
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

function showStoryStatus(message) {
  storyStatus.hidden = false;
  storyStatus.textContent = message;
}

save.addEventListener('click', savePhoto);
share.addEventListener('click', sharePhoto);
storyShare.addEventListener('click', async () => {
  if (!result) {
    showStoryStatus('Preparando a foto. Tente de novo em instantes.');
    return;
  }
  const current = result;
  const payload = { files: [current], text: 'Minha Polaroide Summer Archives · @eraslabel https://cam.eraslabel.com/' };
  try {
    if (navigator.share && navigator.canShare?.({ files: [current] })) {
      await navigator.share(payload);
      return;
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
  }
  download(current);
  showStoryStatus('Abra o Instagram e escolha a Polaroide baixada para seu Story. Marque @eraslabel.');
});

const cameraFallback = elements['camera-fallback'];
const guide = elements['first-guide'];
const sound = elements['shutter-sound'];
let audio;
let flashMotion;

function readPreference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function savePreference(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

function syncCameraDock() {
  dock.hidden = !document.body.classList.contains('polaroid-result-open') && !(isVideoMode() && !viewfinder.hidden);
}

function showCameraFallback() {
  setResultMode(false);
  cameraFallback.hidden = false;
  elements['camera-fallback-text'].textContent = 'Câmera indisponível aqui. Você pode enviar uma foto da galeria.';
  report();
}

function dismissGuide() {
  guide.hidden = true;
  savePreference('eras-guide-seen', 'yes');
}

function openGallery() {
  dismissGuide();
  file.click();
}

function shutterFeedback() {
  flashMotion?.cancel();
  flashMotion = elements['capture-flash'].animate([{ opacity: flashMode === 'screen' ? 1 : .86 }, { opacity: 0 }], { duration: 150 });
  try { navigator.vibrate?.(16); } catch {}
  if (sound.getAttribute('aria-pressed') !== 'true') return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    audio.resume().catch(() => {});
    const buffer = audio.createBuffer(1, Math.round(audio.sampleRate * .075), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const position = i / samples.length;
      samples[i] = (Math.random() * 2 - 1) * .42 * (Math.exp(-position * 15) + .45 * Math.exp(-Math.abs(position - .48) * 24));
    }
    const click = audio.createBufferSource();
    click.buffer = buffer;
    click.connect(audio.destination);
    click.start();
  } catch {}
}

guide.hidden = readPreference('eras-guide-seen') === 'yes';
if (!guide.hidden) savePreference('eras-guide-seen', 'yes');
elements['skip-guide'].addEventListener('click', dismissGuide);
sound.setAttribute('aria-pressed', String(readPreference('eras-shutter-sound') !== 'off'));
sound.addEventListener('click', () => {
  const enabled = sound.getAttribute('aria-pressed') !== 'true';
  sound.setAttribute('aria-pressed', String(enabled));
  savePreference('eras-shutter-sound', enabled ? 'on' : 'off');
});
function updateTonePreview() {
  showingOriginal = false;
  if (!viewfinder.hidden) paintViewfinder();
  else if (image) { render(); queueExport(); }
}

const photoEditor = createPhotoEditor(elements['photo-adjustments'], {
  readStyle: () => ({ filter: selectors.filter, exposure: exposure.value, grain: grain.value }),
  applyStyle: style => {
    exposure.value = style.exposure ?? '0';
    grain.value = style.grain ?? String(defaultGrainStrength * 100);
    grainValue.value = grain.value + '%';
    exposure.dispatchEvent(new Event('input'));
    selectors.selectFilter(style.filter);
    updateTonePreview();
    if (image) refreshSelectors();
  },
  onAdjust: updateTonePreview,
  onCommit: () => { if (image) refreshSelectors(); },
});

openCamera(facingMode, false, true);