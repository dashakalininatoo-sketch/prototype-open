let items = window.WARDROBE_ITEMS || [];
let apiReady = false;
let actionItemId = null;
const params = new URLSearchParams(location.search);
const preset = params.get('season');
const archiveView = params.get('view') === 'archive';
document.querySelector('.catalog-page').classList.toggle('catalog-page--archive', archiveView);
const selectedSeasons = new Set(archiveView ? [] : preset === 'transition' ? ['autumn', 'spring'] : ['summer', 'winter'].includes(preset) ? [preset] : []);
let selectedType = '';
let selectedBrand = '';
let query = '';

const typeOrder = ['tops', 'dresses', 'pants', 'skirts', 'outerwear', 'jackets', 'shoes', 'bags', 'accessories', 'jewelry'];
const typeLabels = Object.fromEntries(items.map(item => [item.type, item.typeLabel]));
const seasonLabels = { spring: 'Весна', summer: 'Лето', autumn: 'Осень', winter: 'Зима' };
const dateLabel = value => new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', year:'numeric'}).format(new Date(value));
const elements = {
  title: document.getElementById('catalog-title'), count: document.getElementById('result-count'),
  search: document.getElementById('search'), tabs: document.getElementById('type-tabs'),
  grid: document.getElementById('item-grid'), empty: document.getElementById('empty-state'),
  toggle: document.getElementById('filter-toggle'), filters: document.getElementById('filters'),
  filtersDialog: document.getElementById('filters-dialog'), actionsDialog: document.getElementById('item-actions-dialog'),
  actionsHeading: document.getElementById('item-actions-heading'),
  confirmDialog: document.getElementById('confirm-delete-dialog'), confirmDelete: document.getElementById('confirm-delete'),
  seasons: document.getElementById('season-options'), brand: document.getElementById('brand-filter'),
  filterCount: document.getElementById('filter-count'), clear: document.getElementById('clear-filters'),
  notice: document.getElementById('preview-notice')
};

const normalize = value => String(value || '').toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
const esc = value => String(value || '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const notice = message => { elements.notice.textContent = message; elements.notice.hidden = false; clearTimeout(notice.timer); notice.timer = setTimeout(() => { elements.notice.hidden = true; }, 3000); };
iosSheet.setup(elements.filtersDialog);
iosSheet.setup(elements.actionsDialog);
iosSheet.setup(elements.confirmDialog);
elements.filtersDialog.addEventListener('close', () => elements.toggle.setAttribute('aria-expanded', 'false'));
elements.actionsDialog.addEventListener('close', () => {
  elements.grid.querySelectorAll('.item-more[aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
});

function renderTabs() {
  elements.tabs.innerHTML = [{id:'',label:'Все'}, ...typeOrder.filter(id => items.some(item => item.type === id)).map(id => ({id,label:typeLabels[id]}))]
    .map(type => `<button type="button" role="tab" data-type="${esc(type.id)}" aria-selected="${selectedType === type.id}">${esc(type.label)}</button>`).join('');
}

function renderFilters() {
  elements.seasons.innerHTML = Object.entries(seasonLabels).map(([id,label]) => `<button type="button" data-season="${id}" aria-pressed="${selectedSeasons.has(id)}">${label}</button>`).join('');
  const brands = [...new Set(items.map(item => item.brand))].sort((a,b) => a.localeCompare(b,'ru'));
  elements.brand.innerHTML = '<option value="">Все бренды</option>' + brands.map(brand => `<option value="${esc(brand)}">${esc(brand)}</option>`).join('');
  elements.brand.value = selectedBrand;
  const count = selectedSeasons.size + Number(Boolean(selectedType)) + Number(Boolean(selectedBrand));
  elements.filterCount.textContent = count ? `(${count})` : '';
}

function titleForSeasons() {
  if (archiveView) return 'Архив';
  if (selectedSeasons.size === 1 && selectedSeasons.has('summer')) return 'Лето';
  if (selectedSeasons.size === 1 && selectedSeasons.has('winter')) return 'Зима';
  if (selectedSeasons.size === 2 && selectedSeasons.has('autumn') && selectedSeasons.has('spring')) return 'Осень / весна';
  return 'Все вещи';
}

function render() {
  const visible = items.filter(item => {
    if (Boolean(item.archived) !== archiveView) return false;
    if (archiveView) return true;
    const seasonMatch = !selectedSeasons.size || item.seasons.some(season => selectedSeasons.has(season));
    const text = normalize([item.name,item.brand,item.color,item.legacyNumber].join(' '));
    return seasonMatch && (!selectedType || item.type === selectedType) && (!selectedBrand || item.brand === selectedBrand) && (!query || text.includes(normalize(query)));
  });
  if (archiveView) visible.sort((a, b) => String(b.archivedAt || '').localeCompare(String(a.archivedAt || '')));
  elements.title.textContent = titleForSeasons();
  document.title = `${elements.title.textContent} — Мой гардероб`;
  elements.count.textContent = `${visible.length} ${visible.length % 10 === 1 && visible.length % 100 !== 11 ? 'вещь' : [2,3,4].includes(visible.length % 10) && ![12,13,14].includes(visible.length % 100) ? 'вещи' : 'вещей'}`;
  elements.empty.textContent = archiveView ? 'В архиве пока нет вещей.' : 'Ничего не найдено. Измените поиск или фильтры.';
  elements.empty.hidden = visible.length > 0;
  elements.grid.classList.toggle('archive-list', archiveView);
  elements.grid.innerHTML = archiveView ? visible.map(item => `<article class="archive-item">
    <div class="archive-item-photo">${item.image ? `<img src="${esc(item.image)}" alt="" loading="lazy">` : '<span class="photo-missing">Фото пока нет</span>'}</div>
    <div class="archive-item-content"><span class="archive-item-brand">${esc(item.brand)}</span><h2 class="archive-item-name">${esc(item.name)}</h2><p class="archive-item-date">${item.expiresAt ? `Удалится ${dateLabel(item.expiresAt)}` : 'Удалится через 6 месяцев'}</p><div class="archive-item-actions"><button type="button" data-action="restore" data-id="${esc(item.id)}">Восстановить</button><button type="button" data-action="delete-forever" data-id="${esc(item.id)}">Удалить навсегда</button></div></div>
  </article>`).join('') : visible.map(item => `<article class="item-card">
    <div class="item-visual"><a class="item-open" href="detail.html?id=${encodeURIComponent(item.id)}${archiveView ? '&view=archive' : ''}" aria-label="Открыть вещь: ${esc(item.name)}">${item.image ? `<img src="${esc(item.image)}" alt="" loading="lazy">` : `<span class="photo-missing">Фото пока нет</span>`}</a><button type="button" class="item-favorite" aria-label="${item.favorite ? 'Убрать из любимых' : 'Отметить как любимое'}: ${esc(item.name)}" aria-pressed="${Boolean(item.favorite)}" data-action="favorite" data-id="${esc(item.id)}">${item.favorite ? '♥' : '♡'}</button></div>
    <div class="item-body"><span class="item-brand">${esc(item.brand)}</span><a class="item-name" href="detail.html?id=${encodeURIComponent(item.id)}${archiveView ? '&view=archive' : ''}">${esc(item.name)}</a><span class="item-color"><span class="color-swatch" aria-hidden="true" style="background:${colorSwatch(item.color)}"></span>${esc(item.color)}</span><button type="button" class="item-more" data-id="${esc(item.id)}" aria-label="Действия с вещью: ${esc(item.name)}" aria-expanded="false">⋮</button></div>
  </article>`).join('');
  if (!archiveView) { renderTabs(); renderFilters(); }
}

elements.search.addEventListener('input', event => { query = event.target.value; render(); });
elements.tabs.addEventListener('click', event => { const button = event.target.closest('[data-type]'); if (!button) return; selectedType = button.dataset.type; render(); elements.tabs.querySelector('[aria-selected="true"]').scrollIntoView({block:'nearest',inline:'nearest'}); });
elements.seasons.addEventListener('click', event => { const button = event.target.closest('[data-season]'); if (!button) return; const season = button.dataset.season; selectedSeasons.has(season) ? selectedSeasons.delete(season) : selectedSeasons.add(season); render(); });
elements.brand.addEventListener('change', event => { selectedBrand = event.target.value; render(); });
elements.toggle.addEventListener('click', () => { iosSheet.open(elements.filtersDialog, elements.toggle); elements.toggle.setAttribute('aria-expanded', 'true'); });
elements.clear.addEventListener('click', () => { selectedSeasons.clear(); selectedType = ''; selectedBrand = ''; query = ''; elements.search.value = ''; render(); });
elements.grid.addEventListener('click', event => {
  const more = event.target.closest('.item-more');
  if (more) {
    const item = items.find(entry => entry.id === more.dataset.id);
    actionItemId = item?.id;
    elements.actionsHeading.textContent = item?.name || 'Действия с вещью';
    for (const button of elements.actionsDialog.querySelectorAll('[data-action]')) {
      button.hidden = archiveView ? !['restore', 'delete-forever'].includes(button.dataset.action) : !['replace', 'delete'].includes(button.dataset.action);
    }
    iosSheet.open(elements.actionsDialog, more);
    more.setAttribute('aria-expanded', 'true');
    return;
  }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  if (archiveView) {
    actionItemId = action.dataset.id;
    if (action.dataset.action === 'restore') return changeArchive('restore');
    if (action.dataset.action === 'delete-forever') return iosSheet.open(elements.confirmDialog, action);
  }
  if (action.dataset.action === 'favorite') toggleFavorite(action.dataset.id);
});
elements.actionsDialog.addEventListener('click', event => {
  const action = event.target.closest('[data-action]');
  if (!action) return;
  iosSheet.close(elements.actionsDialog);
  if (action.dataset.action === 'delete-forever') return iosSheet.open(elements.confirmDialog, elements.grid.querySelector(`[data-id="${actionItemId}"].item-more`));
  if (action.dataset.action === 'replace') return notice('Добавление в список покупок пока не подключено.');
  changeArchive(action.dataset.action);
});
elements.confirmDelete.addEventListener('click', async () => {
  if (!apiReady) return notice('Откройте каталог через локальный сервер, чтобы сохранить изменения.');
  try {
    const response = await fetch(`/api/items/${encodeURIComponent(actionItemId)}`, {method:'DELETE'});
    if (!response.ok) throw new Error();
    iosSheet.close(elements.confirmDialog);
    items = items.filter(item => item.id !== actionItemId);
    render();
    notice('Вещь удалена навсегда.');
  } catch { notice('Не удалось удалить вещь. Попробуйте ещё раз.'); }
});

async function toggleFavorite(id) {
  if (!apiReady) return notice('Откройте каталог через локальный сервер, чтобы сохранить изменения.');
  const item = items.find(entry => entry.id === id);
  if (!item) return;
  try {
    const response = await fetch(`/api/items/${encodeURIComponent(id)}/favorite`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({favorite:!item.favorite})});
    if (!response.ok) throw new Error();
    Object.assign(item, await response.json());
    render();
  } catch { notice('Не удалось сохранить лайк. Попробуйте ещё раз.'); }
}

async function changeArchive(action) {
  if (!apiReady) return notice('Откройте каталог через локальный сервер, чтобы сохранить изменения.');
  const endpoint = action === 'delete' ? 'archive' : 'restore';
  try {
    const response = await fetch(`/api/items/${encodeURIComponent(actionItemId)}/${endpoint}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'});
    if (!response.ok) throw new Error();
    const item = items.find(entry => entry.id === actionItemId);
    Object.assign(item, await response.json());
    render();
    notice(action === 'delete' ? 'Вещь в архиве. Она удалится через 6 месяцев.' : 'Вещь восстановлена.');
  } catch { notice('Не удалось сохранить изменение. Попробуйте ещё раз.'); }
}

async function loadItems() {
  try {
    const response = await fetch('/api/items', {cache:'no-store'});
    if (!response.ok) throw new Error();
    items = await response.json();
    apiReady = true;
    render();
  } catch { /* The static preview remains readable; changes require the server. */ }
}

render();
loadItems();
