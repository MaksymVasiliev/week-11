const API_URL = 'https://rickandmortyapi.com/api/character';

// Єдиний об'єкт стану
const state = {
  status: 'loading', // 'loading' | 'ok' | 'empty' | 'error'
  characters: [],
  page: 1,
  pages: 1,
  query: '',
  error: '',
  selectedId: null, // id персонажа, обраного для нотатки
  requestId: 0, // захист від «гонки» запитів
};

const app = document.getElementById('app');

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
    </form>`;

  let content = '';

  if (state.status === 'loading') {
    content = '<p class="loading">Завантаження…</p>';
  } else if (state.status === 'error') {
    content = `<p class="error">${escapeHtml(state.error)}</p>`;
  } else if (state.status === 'empty') {
    content = '<p class="empty">Нічого не знайдено</p>';
  } else {
    const cards = state.characters
      .map(
        (c) => `
        <li class="card${c.id === state.selectedId ? ' selected' : ''}" data-id="${c.id}"
            tabindex="0" aria-selected="${c.id === state.selectedId}">
          <img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)}" width="150" height="150">
          <h2 class="name">${escapeHtml(c.name)}</h2>
          <p><span class="status">${escapeHtml(c.status)}</span> — <span class="species">${escapeHtml(c.species)}</span></p>
        </li>`
      )
      .join('');

    content = `
      <ul class="list">${cards}</ul>
      <nav class="pager">
        <button type="button" data-action="prev" ${state.page <= 1 ? 'disabled' : ''}>← Назад</button>
        <span>Сторінка ${state.page} з ${state.pages}</span>
        <button type="button" data-action="next" ${state.page >= state.pages ? 'disabled' : ''}>Далі →</button>
      </nav>`;
  }

  app.innerHTML = form + content;
}

async function loadCharacters() {
  const id = ++state.requestId;
  state.status = 'loading';
  render();

  const params = new URLSearchParams({ page: state.page });
  if (state.query) params.set('name', state.query);

  try {
    const response = await fetch(`${API_URL}?${params}`);
    if (id !== state.requestId) return; // прийшла відповідь на застарілий запит

    // 404 на пошук — це «нічого не знайдено», а не помилка
    if (response.status === 404 && state.query) {
      state.characters = [];
      state.pages = 1;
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
  const card = event.target.closest('.card');
  if (card && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    selectCard(card);
  }
});

app.addEventListener('click', (event) => {
  const card = event.target.closest('.card');
  if (card) {
    selectCard(card);
    return;
  }

  const action = event.target.dataset.action;
  if (action === 'prev' && state.page > 1) {
    state.page--;
    loadCharacters();
  } else if (action === 'next' && state.page < state.pages) {
    state.page++;
    loadCharacters();
  }
});

loadCharacters();
