import { compose, frames } from './composition.js';
import { cameras } from './treatments.js';

function createRail(container, name, options) {
  container.addEventListener('wheel', event => {
    if (!event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || event.ctrlKey) return;
    const before = container.scrollLeft;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? container.clientWidth : 1;
    container.scrollLeft += event.deltaY * unit;
    if (before !== container.scrollLeft) event.preventDefault();
  }, { passive: false });
  const group = document.createDocumentFragment();
  const choices = options.map(({ value, text, description, silhouette }, index) => {
    const label = document.createElement('label');
    label.className = 'option-tile';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = value;
    input.checked = index === 0;
    const sample = document.createElement('span');
    sample.className = 'option-sample';
    sample.setAttribute('aria-hidden', 'true');
    const thumbnail = document.createElement('canvas');
    sample.append(thumbnail);
    if (silhouette) {
      label.dataset.film = value;
      const camera = document.createElement('i');
      camera.className = 'camera-silhouette';
      camera.dataset.shape = silhouette;
      sample.append(camera);
    }
    const title = document.createElement('span');
    title.className = 'option-title';
    title.textContent = text;
    label.append(input, sample, title);
    if (name === 'frame-style') {
      label.addEventListener('click', event => {
        if (event.target === input) return;
        event.preventDefault();
        input.click();
      });
    }
    if (description) {
      const caption = document.createElement('span');
      caption.className = 'option-caption';
      caption.textContent = description;
      label.append(caption);
    }
    group.append(label);
    return { input, thumbnail, text };
  });
  container.replaceChildren(group);
  addNavigation(container, choices);
  return choices;
}

function addNavigation(rail, choices) {
  const nav = document.createElement('div');
  nav.className = 'rail-navigation';
  const arrows = [-1, 1].map(direction => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rail-arrow';
    button.textContent = direction < 0 ? '‹' : '›';
    button.setAttribute('aria-label', direction < 0 ? 'Opção anterior' : 'Próxima opção');
    button.addEventListener('click', () => {
      const selected = choices.findIndex(({ input }) => input.checked);
      const next = choices[selected + direction];
      if (next) next.input.click();
    });
    nav.append(button);
    return button;
  });
  const row = document.createElement('div');
  row.className = 'rail-row';
  rail.before(row);
  row.append(rail, nav);

  function updateSelection(center) {
    const index = choices.findIndex(({ input }) => input.checked);
    arrows[0].disabled = index === 0;
    arrows[1].disabled = index === choices.length - 1;
    if (!center) return;
    const card = choices[index].input.parentElement;
    const viewport = rail.getBoundingClientRect();
    const bounds = card.getBoundingClientRect();
    rail.scrollTo({
      left: rail.scrollLeft + (bounds.left + bounds.right - viewport.left - viewport.right) / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  rail.addEventListener('change', () => updateSelection(true));
  updateSelection(false);

  let drag;
  let suppressClick = false;
  rail.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, start: event.clientX, scroll: rail.scrollLeft };
    suppressClick = false;
  });
  rail.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.start) < 5 && !suppressClick) return;
    if (!suppressClick) {
      rail.setPointerCapture(event.pointerId);
      rail.classList.add('is-dragging');
      suppressClick = true;
    }
    rail.scrollLeft = drag.scroll + drag.start - event.clientX;
  });
  function finishDrag() {
    drag = undefined;
    rail.classList.remove('is-dragging');
  }
  rail.addEventListener('pointerup', finishDrag);
  rail.addEventListener('pointercancel', finishDrag);
  rail.addEventListener('lostpointercapture', finishDrag);
  rail.addEventListener('pointerleave', () => { if (!suppressClick) finishDrag(); });
  rail.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }, true);
}

export function createSelectors(cameraRail, frameRail) {
  const cameraChoices = createRail(cameraRail, 'camera-profile', cameras.map(
    ([value, text, description, silhouette]) => ({ value, text, description, silhouette }),
  ));
  const frameChoices = createRail(frameRail, 'frame-style', frames.map(
    ({ id, name }) => ({ value: id, text: name }),
  ));
  let thumbnailImage;
  let thumbnailOrientation;

  return {
    get filter() { return cameraChoices.find(({ input }) => input.checked).input.value; },
    get cameraName() { return cameraChoices.find(({ input }) => input.checked).text; },
    get frameName() { return frameChoices.find(({ input }) => input.checked).text; },
    get frame() { return frameChoices.find(({ input }) => input.checked).input.value; },
    selectFilter(value) {
      const choice = cameraChoices.find(({ input }) => input.value === value);
      if (choice && !choice.input.checked) choice.input.click();
    },
    selectFrame(value) {
      const choice = frameChoices.find(({ input }) => input.value === value);
      if (choice && !choice.input.checked) choice.input.click();
    },
    refresh(image, layout) {
      const { turns, mirrored, grainStrength } = layout;
      const orientation = turns + ':' + mirrored + ':' + grainStrength;
      if (thumbnailImage !== image || thumbnailOrientation !== orientation) {
        for (const { input, thumbnail } of cameraChoices) {
          compose(thumbnail, image, { filter: input.value, frame: 'ivory', turns, mirrored, grainStrength, maxEdge: 152 });
        }
        thumbnailImage = image;
        thumbnailOrientation = orientation;
      }
      for (const { input, thumbnail } of frameChoices) {
        compose(thumbnail, image, { filter: this.filter, frame: input.value, ...layout, maxEdge: 160 });
      }
    },
  };
}
