const controls = [
  ['intensity', 'Intensidade do filtro', 0, 100, 100],
  ['saturation', 'Saturação', -100, 100, 0],
  ['highlights', 'Realces', -100, 100, 0],
  ['shadows', 'Sombras', -100, 100, 0],
  ['blacks', 'Pretos', -100, 100, 0],
  ['whites', 'Brancos', -100, 100, 0],
];

const storageKey = 'eras-photo-presets-v1';

export function createPhotoEditor(panel, { readStyle, applyStyle, onAdjust, onCommit }) {
  const inputs = new Map();
  for (const [key, title, min, max, initial] of controls) {
    const label = document.createElement('label');
    label.className = 'camera-exposure';
    const field = document.createElement('input');
    Object.assign(field, { type: 'range', min, max, value: initial });
    const output = document.createElement('output');
    const name = document.createElement('span');
    name.textContent = title;
    const sync = () => { output.value = field.value + (key === 'intensity' ? '%' : ''); };
    field.addEventListener('input', () => { sync(); onAdjust(); });
    field.addEventListener('change', onCommit);
    inputs.set(key, { field, sync });
    label.append(name, output, field);
    panel.querySelector('.tone-sliders').append(label);
    sync();
  }

  const form = panel.querySelector('form');
  const picker = panel.querySelector('select');
  const status = panel.querySelector('[role=status]');
  const apply = panel.querySelector('[data-apply-preset]');
  const remove = panel.querySelector('[data-remove-preset]');
  let presets = [];
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(stored)) presets = stored.filter(item => typeof item?.name === 'string' && item.style && item.adjustments);
  } catch {}

  function read() {
    return Object.fromEntries([...inputs].map(([key, { field }]) => [key, Number(field.value)]));
  }

  function set(values = {}) {
    for (const [key, , min, max, initial] of controls) {
      const value = Number(values[key]);
      const { field, sync } = inputs.get(key);
      field.value = Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : initial;
      sync();
    }
  }

  function updatePicker(name = '') {
    picker.replaceChildren(new Option('Escolha uma pré-definição', ''));
    for (const item of presets) picker.add(new Option(item.name, item.name));
    picker.value = name;
    apply.disabled = remove.disabled = !picker.value;
  }

  function save(next) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      presets = next;
      return true;
    } catch {
      status.textContent = 'O navegador não permitiu salvar a pré-definição.';
      return false;
    }
  }

  picker.addEventListener('change', () => { apply.disabled = remove.disabled = !picker.value; });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const input = form.elements.presetName;
    const name = input.value.trim();
    if (!name) return;
    const preset = { name, style: readStyle(), adjustments: read() };
    if (!save([...presets.filter(item => item.name !== name), preset])) return;
    updatePicker(name);
    input.value = '';
    status.textContent = 'Pré-definição salva neste navegador.';
  });
  apply.addEventListener('click', () => {
    const preset = presets.find(item => item.name === picker.value);
    if (!preset) return;
    set(preset.adjustments);
    applyStyle(preset.style);
    status.textContent = 'Pré-definição aplicada.';
  });
  remove.addEventListener('click', () => {
    if (!picker.value || !save(presets.filter(item => item.name !== picker.value))) return;
    updatePicker();
    status.textContent = 'Pré-definição removida.';
  });
  panel.querySelector('[data-reset-tone]').addEventListener('click', () => { set(); onAdjust(); onCommit(); });
  updatePicker();
  return { read, reset: () => set() };
}
