const API_URL = 'https://rickandmortyapi.com/api/character';

// ───────────────────────── localStorage ─────────────────────────

// Обрані: localStorage["favorites"] — JSON-масив id
function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem('favorites'));
    return Array.isArray(saved) ? saved.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

// Нотатки: localStorage["notes"] — об'єкт { id: текст }
function loadNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem('notes'));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

// Повертає текст помилки або '' (сховище може бути переповнене чи заблоковане)
function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return '';
  } catch {
    return 'Не вдалося зберегти дані в браузері';
  }
}

// ───────────────────────── Стан ─────────────────────────

// Єдине джерело правди: render() малює все лише звідси
const state = {
  status: 'loading', // 'loading' | 'ok' | 'empty' | 'error'
  characters: [],
  page: 1,
  pages: 1,
  next: null, // info.next — URL наступної сторінки або null
  prev: null, // info.prev — URL попередньої сторінки або null
  query: '', // застосований пошуковий запит
  searchDraft: '', // те, що зараз набрано в полі пошуку
  error: '',
  requestId: 0, // захист від «гонки» запитів
  selectedId: null, // id картки, обраної для нотатки
  favorites: loadFavorites(),
  onlyFavorites: false,
  notes: loadNotes(),
  noteDraft: '',
  noteError: '',
  focusRequest: null, // куди обробник просить поставити фокус після render() (одноразово)
  lastFocus: null, // останній елемент із фокусом — щоб повернути його після перемальовування
};

const app = document.getElementById('app');

// ───────────────────────── DOM-хелпер ─────────────────────────

// Створює елемент лише через createElement / textContent / setAttribute
function h(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'className') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key in node && key !== 'list') node[key] = value; // id, type, value, checked, disabled…
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of [].concat(children)) {
    if (child) node.append(child);
  }
  return node;
}

// ───────────────────────── Відмальовування ─────────────────────────

function renderSearch() {
  return h('form', { id: 'search-form', className: 'search' }, [
    h('input', {
      type: 'search',
      id: 'search',
      name: 'name',
      placeholder: "Пошук за ім'ям",
      value: state.searchDraft,
      dataset: { focus: 'search' },
    }),
    h('button', { type: 'submit', text: 'Шукати', dataset: { focus: 'search-submit' } }),
  ]);
}

function renderOnlyFavorites() {
  return h('label', { className: 'only-favorites' }, [
    h('input', {
      type: 'checkbox',
      id: 'only-favorites',
      checked: state.onlyFavorites,
      dataset: { focus: 'only-favorites' },
    }),
    ' Лише обрані',
  ]);
}

function renderNoteForm() {
  if (state.selectedId === null) {
    return h('p', { className: 'note-hint', text: 'Оберіть картку, щоб додати нотатку' });
  }

  const character = state.characters.find((c) => c.id === state.selectedId);
  const title = character ? character.name : `#${state.selectedId}`;

  return h('form', { id: 'note-form', className: 'note-form' }, [
    h('label', { htmlFor: 'note' }, ['Нотатка для: ', h('strong', { text: title })]),
    h('textarea', {
      id: 'note',
      name: 'note',
      rows: 2,
      value: state.noteDraft,
      dataset: { focus: 'note' },
    }),
    h('button', { type: 'submit', text: 'Зберегти', dataset: { focus: 'note-submit' } }),
    state.noteError && h('p', { className: 'error', text: state.noteError }),
  ]);
}

function renderCard(c) {
  const isFav = state.favorites.includes(c.id);
  const isSelected = c.id === state.selectedId;
  const classes = ['card'];
  if (isSelected) classes.push('selected');
  if (isFav) classes.push('favorite');
  const note = state.notes[c.id];

  return h(
    'li',
    {
      className: classes.join(' '),
      tabIndex: 0,
      'aria-selected': String(isSelected),
      dataset: { id: c.id, focus: `card-${c.id}` },
    },
    [
      h('img', { src: c.image, alt: c.name, width: 150, height: 150 }),
      h('h2', { className: 'name', text: c.name }),
      h('p', {}, [
        h('span', { className: 'status', text: c.status }),
        ' — ',
        h('span', { className: 'species', text: c.species }),
      ]),
      note && h('p', { className: 'note', text: note }),
      h('button', {
        type: 'button',
        className: 'fav',
        'aria-pressed': String(isFav),
        text: isFav ? '★ В обраних' : '☆ В обрані',
        dataset: { focus: `fav-${c.id}` },
      }),
    ]
  );
}

function renderPager() {
  return h('nav', { className: 'pager' }, [
    h('button', {
      type: 'button',
      id: 'prev',
      disabled: !state.prev,
      text: '← Назад',
      dataset: { focus: 'prev' },
    }),
    h('span', { text: `Сторінка ${state.page} з ${state.pages}` }),
    h('button', {
      type: 'button',
      id: 'next',
      disabled: !state.next,
      text: 'Далі →',
      dataset: { focus: 'next' },
    }),
  ]);
}

function renderContent() {
  if (state.status === 'loading') {
    return [h('p', { className: 'loading', text: 'Завантаження…' })];
  }
  if (state.status === 'error') {
    return [h('p', { className: 'error', text: state.error })];
  }
  if (state.status === 'empty') {
    return [h('p', { className: 'empty', text: 'Нічого не знайдено' })];
  }

  const visible = state.onlyFavorites
    ? state.characters.filter((c) => state.favorites.includes(c.id))
    : state.characters;

  const list = visible.length
    ? h('ul', { className: 'list' }, visible.map(renderCard))
    : h('p', { className: 'no-favorites', text: 'На цій сторінці немає обраних' });

  return [renderNoteForm(), list, renderPager()];
}

// Єдина функція відмальовування: будує весь #app зі стану
function render() {
  // DOM буде створено заново, тож запам'ятовуємо, де був фокус і курсор
  const active = document.activeElement;
  const activeKey = active && app.contains(active) ? active.dataset.focus : undefined;
  const focusWasInApp = !active || active === document.body || app.contains(active);

  let selection = null;
  if (activeKey && ['search', 'textarea'].includes(active.type)) {
    selection = [active.selectionStart, active.selectionEnd];
  }

  const key = state.focusRequest || activeKey || state.lastFocus;
  state.focusRequest = null;
  state.lastFocus = key;

  app.replaceChildren(renderSearch(), renderOnlyFavorites(), ...renderContent());

  // Не забираємо фокус, якщо користувач перейшов кудись поза #app
  if (key && focusWasInApp) {
    const target = [...app.querySelectorAll('[data-focus]')].find((el) => el.dataset.focus === key);
    if (target && !target.disabled) {
      target.focus();
      if (selection && key === activeKey) {
        try {
          target.setSelectionRange(...selection);
        } catch {
          // деякі типи полів не підтримують setSelectionRange
        }
      }
    }
  }
}

// ───────────────────────── Дані з API ─────────────────────────

// url — готове посилання з info.next / info.prev; без нього — перша сторінка пошуку
async function loadCharacters(url) {
  const id = ++state.requestId;
  state.status = 'loading';
  render();

  if (!url) {
    const params = new URLSearchParams({ page: 1 });
    if (state.query) params.set('name', state.query);
    url = `${API_URL}?${params}`;
  }

  try {
    const response = await fetch(url);
    if (id !== state.requestId) return; // відповідь на застарілий запит

    // 404 на пошук — це «нічого не знайдено», а не помилка
    if (response.status === 404 && state.query) {
      Object.assign(state, {
        characters: [],
        page: 1,
        pages: 1,
        next: null,
        prev: null,
        status: 'empty',
      });
    } else if (!response.ok) {
      throw new Error(`Помилка сервера: ${response.status}`);
    } else {
      const data = await response.json();
      if (id !== state.requestId) return;

      Object.assign(state, {
        characters: data.results,
        pages: data.info.pages,
        next: data.info.next,
        prev: data.info.prev,
        page: Number(new URL(url).searchParams.get('page')) || 1,
        status: 'ok',
      });
    }
  } catch (err) {
    if (id !== state.requestId) return;
    state.status = 'error';
    state.error =
      err instanceof TypeError ? 'Немає з’єднання з сервером' : err.message || 'Невідома помилка';
  }

  render();
}

// ───────────────────────── Події ─────────────────────────
// Обробники лише змінюють стан і викликають render() (або завантаження, що теж закінчується render())

function selectCard(id) {
  if (id !== state.selectedId) {
    state.selectedId = id;
    state.noteDraft = state.notes[id] || '';
    state.noteError = '';
  }
  state.focusRequest = `card-${id}`;
  render();
}

app.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;

  if (form.id === 'search-form') {
    state.query = form.elements.name.value.trim();
    state.searchDraft = state.query;
    loadCharacters();
  } else if (form.id === 'note-form') {
    state.noteDraft = form.elements.note.value;
    const text = state.noteDraft.trim();
    if (!text) {
      state.noteError = 'Введіть нотатку';
    } else {
      state.notes = { ...state.notes, [state.selectedId]: text };
      state.noteDraft = text;
      state.noteError = persist('notes', state.notes);
    }
    state.focusRequest = 'note';
    render();
  }
});

// Чернетки полів: стан оновлюється на кожен символ, render() не потрібен,
// бо поле вже показує саме це значення
app.addEventListener('input', (event) => {
  if (event.target.id === 'search') state.searchDraft = event.target.value;
  if (event.target.id === 'note') state.noteDraft = event.target.value;
});

app.addEventListener('change', (event) => {
  if (event.target.id === 'only-favorites') {
    state.onlyFavorites = event.target.checked;
    render();
  }
});

app.addEventListener('keydown', (event) => {
  // Лише коли фокус на самій картці — Enter/пробіл на кнопці .fav мають натискати її
  const card = event.target.closest('.card');
  if (card && event.target === card && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    selectCard(Number(card.dataset.id));
  }
});

app.addEventListener('click', (event) => {
  const card = event.target.closest('.card');
  const button = event.target.closest('button');

  if (card && button?.classList.contains('fav')) {
    const id = Number(card.dataset.id);
    state.favorites = state.favorites.includes(id)
      ? state.favorites.filter((favId) => favId !== id)
      : [...state.favorites, id];
    persist('favorites', state.favorites);
    // Якщо картка зникне з фільтра «Лише обрані», фокус піде на чекбокс
    const staysVisible = !state.onlyFavorites || state.favorites.includes(id);
    state.focusRequest = staysVisible ? `fav-${id}` : 'only-favorites';
    render();
  } else if (card) {
    selectCard(Number(card.dataset.id));
  } else if (button?.id === 'prev' && state.prev) {
    loadCharacters(state.prev);
  } else if (button?.id === 'next' && state.next) {
    loadCharacters(state.next);
  }
});

loadCharacters();
