const API_URL = 'https://rickandmortyapi.com/api/character';

// Єдиний об'єкт стану
const state = {
  status: 'loading', // 'loading' | 'ok' | 'empty' | 'error'
  characters: [],
  page: 1,
  pages: 1,
  next: null, // info.next — URL наступної сторінки або null
  prev: null, // info.prev — URL попередньої сторінки або null
  query: '',
  error: '',
  selectedId: null, // id персонажа, обраного для нотатки
  requestId: 0, // захист від «гонки» запитів
  favorites: loadFavorites(), // масив id обраних персонажів
  onlyFavorites: false, // показувати лише обрані з поточної сторінки
};

const app = document.getElementById('app');

// Обрані зберігаються в localStorage під ключем favorites як JSON-масив id
function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem('favorites'));
    return Array.isArray(saved) ? saved.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

function saveFavorites() {
  localStorage.setItem('favorites', JSON.stringify(state.favorites));
}

function toggleFavorite(id) {
  state.favorites = state.favorites.includes(id)
    ? state.favorites.filter((favId) => favId !== id)
    : [...state.favorites, id];
  saveFavorites();
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Єдина функція відмальовування
function render() {
  const form = `
    <form id="search-form" class="search">
      <input type="search" id="search" name="name" placeholder="Пошук за ім'ям"
             value="${escapeHtml(state.query)}">
      <button type="submit">Шукати</button>
    </form>
    <label class="only-favorites">
      <input type="checkbox" id="only-favorites" ${state.onlyFavorites ? 'checked' : ''}>
      Лише обрані
    </label>`;

  let content = '';

  if (state.status === 'loading') {
    content = '<p class="loading">Завантаження…</p>';
  } else if (state.status === 'error') {
    content = `<p class="error">${escapeHtml(state.error)}</p>`;
  } else if (state.status === 'empty') {
    content = '<p class="empty">Нічого не знайдено</p>';
  } else {
    const visible = state.onlyFavorites
      ? state.characters.filter((c) => state.favorites.includes(c.id))
      : state.characters;

    const cards = visible
      .map((c) => {
        const isFav = state.favorites.includes(c.id);
        const classes = ['card'];
        if (c.id === state.selectedId) classes.push('selected');
        if (isFav) classes.push('favorite');
        return `
        <li class="${classes.join(' ')}" data-id="${c.id}"
            tabindex="0" aria-selected="${c.id === state.selectedId}">
          <img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)}" width="150" height="150">
          <h2 class="name">${escapeHtml(c.name)}</h2>
          <p><span class="status">${escapeHtml(c.status)}</span> — <span class="species">${escapeHtml(c.species)}</span></p>
          <button type="button" class="fav" aria-pressed="${isFav}">
            ${isFav ? '★ В обраних' : '☆ В обрані'}
          </button>
        </li>`;
      })
      .join('');

    const list = visible.length
      ? `<ul class="list">${cards}</ul>`
      : '<p class="no-favorites">На цій сторінці немає обраних</p>';

    content = `
      ${list}
      <nav class="pager">
        <button type="button" id="prev" ${state.prev ? '' : 'disabled'}>← Назад</button>
        <span>Сторінка ${state.page} з ${state.pages}</span>
        <button type="button" id="next" ${state.next ? '' : 'disabled'}>Далі →</button>
      </nav>`;
  }

  app.innerHTML = form + content;
}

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
    if (id !== state.requestId) return; // прийшла відповідь на застарілий запит

    // 404 на пошук — це «нічого не знайдено», а не помилка
    if (response.status === 404 && state.query) {
      state.characters = [];
      state.pages = 1;
      state.page = 1;
      state.next = null;
      state.prev = null;
      state.status = 'empty';
      render();
      return;
    }

    if (!response.ok) {
      throw new Error(`Помилка сервера: ${response.status}`);
    }

    const data = await response.json();
    if (id !== state.requestId) return;

    state.characters = data.results;
    state.pages = data.info.pages;
    state.next = data.info.next;
    state.prev = data.info.prev;
    state.page = Number(new URL(url).searchParams.get('page')) || 1;
    state.status = 'ok';
  } catch (err) {
    if (id !== state.requestId) return;
    state.status = 'error';
    state.error = err.message;
  }

  render();
}

// Делегування подій: #app перемальовується повністю
app.addEventListener('submit', (event) => {
  if (event.target.id !== 'search-form') return;
  event.preventDefault();
  state.query = app.querySelector('#search').value.trim();
  state.page = 1;
  loadCharacters();
});

// Обрати картку для нотатки (клас selected)
function selectCard(card) {
  state.selectedId = Number(card.dataset.id);
  app.querySelectorAll('.card').forEach((el) => {
    const isSelected = el === card;
    el.classList.toggle('selected', isSelected);
    el.setAttribute('aria-selected', isSelected);
  });
}

app.addEventListener('keydown', (event) => {
  // Лише коли фокус на самій картці — Enter/пробіл на кнопці .fav мають її натискати
  const card = event.target.closest('.card');
  if (card && event.target === card && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    selectCard(card);
  }
});

app.addEventListener('change', (event) => {
  if (event.target.id === 'only-favorites') {
    state.onlyFavorites = event.target.checked;
    render();
    app.querySelector('#only-favorites').focus();
  }
});

app.addEventListener('click', (event) => {
  const card = event.target.closest('.card');

  const favButton = event.target.closest('button.fav');
  if (favButton && card) {
    const id = Number(card.dataset.id);
    toggleFavorite(id);
    render();
    // Повертаємо фокус на кнопку, якщо картка лишилась на екрані
    (app.querySelector(`.card[data-id="${id}"] .fav`) || app.querySelector('#only-favorites')).focus();
    return;
  }

  if (card) {
    selectCard(card);
    return;
  }

  const button = event.target.closest('button');
  if (button?.id === 'prev' && state.prev) {
    loadCharacters(state.prev);
  } else if (button?.id === 'next' && state.next) {
    loadCharacters(state.next);
  }
});

loadCharacters();
