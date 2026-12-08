window.ExtraComponents = (() => {
  const names = { news: 'Новости', gallery: 'Галерея', feedback: 'Обратная связь' };
  const assets = new URL('../../assets/img/comp/', document.currentScript.src);
  const prefix = 'popups:extra-components:';
  const fallback = new Map();
  function read(site) {
    if (fallback.has(site)) return fallback.get(site);
    try {
      return JSON.parse(localStorage.getItem(prefix + site)) || {};
    } catch {
      return {};
    }
  }
  let feedbackAvailable = true;
  try {
    feedbackAvailable = window.parent.document.documentElement.dataset.componentsSnapshot !== 'true';
  } catch {
    // Standalone and cross-origin frames receive their mode from the host when available.
  }
  window.addEventListener('message', (event) => {
    if (window.parent === window || event.source !== window.parent || event.data?.type !== 'components:mode') return;
    feedbackAvailable = !event.data.snapshot;
    window.dispatchEvent(new Event('extra-components-change'));
  });
  const available = () => Object.entries(names).filter(([id]) => id !== 'feedback' || (feedbackAvailable && document.documentElement.dataset.componentsSnapshot !== 'true'));
  const enabled = (site, id) => read(site)[id] ?? (
    id === 'news' || (id === 'gallery' && site === 'mili-yar.saby.ws')
  );
  function feedbackState(site) {
    const saved = read(site).feedback;
    if (saved && typeof saved === 'object') return { ...saved, numbers: saved.numbers.slice(0, 1) };
    return { numbers: saved === true ? [1] : [] };
  }
  const optionsFor = (floating) => floating ? [...available(), ['floating-button', 'Плавающая кнопка']] : available();
  const active = (site, floating = false) => optionsFor(floating).flatMap(([id, name]) => {
    const icon = new URL(id + '.svg', assets);
    if (id === 'feedback') {
      return feedbackState(site).numbers.map((number) => ({ id, number, name, icon }));
    }
    return enabled(site, id) ? [{ id, name, icon }] : [];
  });
  function set(site, id, value, notify = true) {
    const state = { ...read(site), [id]: value };
    try {
      localStorage.setItem(prefix + site, JSON.stringify(state));
      fallback.delete(site);
    } catch {
      fallback.set(site, state);
    }
    if (notify) window.dispatchEvent(new Event('extra-components-change'));
  }
  function addFeedback(site, createPage = true) {
    const state = feedbackState(site);
    const [existing] = state.numbers;
    if (existing != null) return existing;
    const number = 1;
    set(site, 'feedback', { numbers: [number], widgetOnly: createPage ? [] : [number] });
    return number;
  }
  function remove(site, id, number) {
    if (id !== 'feedback') {
      set(site, id, false);
      return;
    }
    const state = feedbackState(site);
    const settings = { ...state.settings };
    delete settings[number];
    set(site, id, { ...state, numbers: state.numbers.filter((value) => value !== number), settings });
  }
  function feedbackSettings(site, number) {
    return feedbackState(site).settings?.[number] ?? {};
  }
  function setFeedbackSetting(site, number, field, value) {
    const state = feedbackState(site);
    if (!state.numbers.includes(number)) return;
    const settings = { ...state.settings, [number]: { ...state.settings?.[number], [field]: value } };
    set(site, 'feedback', { ...state, settings }, false);
  }
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(prefix)) window.dispatchEvent(new Event('extra-components-change'));
  });
  function renderRows(list, site, { tag, rowClass, iconClass, nameClass, remove, floating = false }) {
    list.querySelectorAll(':scope > .extra-component-row').forEach((row) => row.remove());
    for (const { id, number, name, icon: iconUrl } of active(site, floating)) {
      const row = document.createElement(tag);
      row.className = rowClass + ' component-group extra-component-row';
      row.dataset.extraComponent = id;
      if (number != null) row.dataset.componentNumber = number;
      row.innerHTML = '<img alt=""><span></span><button class="component-group__remove" type="button"></button>';
      const [icon, label, button] = row.children;
      icon.className = iconClass;
      icon.src = iconUrl;
      label.className = nameClass;
      label.textContent = name;
      button.setAttribute('aria-label', 'Отключить компонент «' + name + '»');
      button.addEventListener('click', () => remove(id, name, number));
      list.append(row);
    }
  }
  function renderChips(list, site, floating = false, onConnect) {
    list.querySelectorAll(':scope > .extra-component-chip').forEach((chip) => chip.remove());
    const options = new Map(optionsFor(floating));
    const chips = [
      ...Array.from(options).filter(([id]) => id !== 'feedback'),
      ['reviews', 'Отзывы'],
      ...Array.from(options).filter(([id]) => id === 'feedback'),
      ['chatbot', 'Чат-бот'],
    ];
    for (const [id, name] of chips) {
      const interactive = options.has(id);
      if (interactive && (id === 'feedback' ? feedbackState(site).numbers.length > 0 : enabled(site, id))) continue;
      const chip = document.createElement(interactive ? 'button' : 'span');
      chip.className = 'chips chips--optional extra-component-chip';
      chip.innerHTML = '<span class="chips__icon"><img alt=""></span><span class="chips__caption"></span>';
      chip.querySelector('img').src = new URL(id + '.svg', assets);
      chip.lastElementChild.textContent = name;
      if (interactive) {
        chip.type = 'button';
        chip.setAttribute('aria-label', 'Подключить компонент: ' + name);
        chip.addEventListener('click', () => {
          if (id === 'feedback') {
            const number = addFeedback(site);
            onConnect?.(id, number);
            return;
          }
          set(site, id, true);
          onConnect?.(id);
        });
      } else {
        chip.classList.add('is-readonly');
      }
      list.append(chip);
    }
  }
  function copy(from, to) {
    for (const [id] of available()) {
      set(to, id, id === 'feedback' ? feedbackState(from) : enabled(from, id));
    }
  }
  function feedbackPages(site) {
    const state = feedbackState(site);
    return active(site).filter(({ id, number }) =>
      id === 'feedback' && (!state.widgetOnly?.includes(number) || state.settings?.[number]?.pageMode)
    ).map((page) => ({ ...page, mode: state.settings?.[page.number]?.pageMode ?? 'page' }));
  }
  function setFeedbackPageMode(site, number, mode) {
    if (!feedbackState(site).numbers.includes(number) || feedbackSettings(site, number).pageMode === mode) return;
    setFeedbackSetting(site, number, 'pageMode', mode);
    window.dispatchEvent(new Event('extra-components-change'));
  }
  const floatingSettings = (site) => read(site)['floating-button']?.settings;
  function saveFloatingSettings(site, settings) {
    if (enabled(site, 'floating-button')) set(site, 'floating-button', { settings }, false);
  }
  return { floatingSettings, saveFloatingSettings, active, addFeedback, feedbackPages, remove, copy, renderRows, renderChips, feedbackSettings, setFeedbackSetting, setFeedbackPageMode };
})();
