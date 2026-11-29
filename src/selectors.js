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
    let thumbnail;
    if (silhouette) {
      label.dataset.film = value;
      const camera = document.createElement('i');
      camera.className = 'camera-silhouette';
      camera.dataset.shape = silhouette;
      sample.append(camera);
    } else {
      thumbnail = document.createElement('canvas');
      sample.append(thumbnail);
    }
    const title = document.createElement('span');
    title.className = 'option-title';
    title.textContent = text;
    label.append(input, sample, title);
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
  return choices;
}

export function createSelectors(cameraRail, frameRail) {
  const cameraChoices = createRail(cameraRail, 'camera-profile', cameras.map(
    ([value, text, description, silhouette]) => ({ value, text, description, silhouette }),
  ));
  const frameChoices = createRail(frameRail, 'frame-style', frames.map(
    ({ id, name }) => ({ value: id, text: name }),
  ));

  return {
    get filter() { return cameraChoices.find(({ input }) => input.checked).input.value; },
    get cameraName() { return cameraChoices.find(({ input }) => input.checked).text; },
    get frame() { return frameChoices.find(({ input }) => input.checked).input.value; },
    refresh(image, layout) {
      for (const { input, thumbnail } of frameChoices) {
        compose(thumbnail, image, { filter: this.filter, frame: input.value, ...layout, maxEdge: 90 });
      }
    },
  };
}
