const items = window.WARDROBE_ITEMS || [];
const params = new URLSearchParams(location.search);
const preset = params.get('season');
const archiveView = params.get('view') === 'archive';
const selectedSeasons = new Set(archiveView ? [] : preset === 'transition' ? ['autumn', 'spring'] : ['summer', 'winter'].includes(preset) ? [preset] : []);
let selectedType = '';
let selectedBrand = '';
let query = '';

const typeOrder = ['tops', 'dresses', 'pants', 'skirts', 'outerwear', 'jackets', 'shoes', 'bags', 'accessories', 'jewelry'];
const typeLabels = Object.fromEntries(items.map(item => [item.type, item.typeLabel]));
const seasonLabels = { spring: 'Весна', summer: 'Лето', autumn: 'Осень', winter: 'Зима' };
const elements = {
  title: document.getElementById('catalog-title'), count: document.getElementById('result-count'),
  search: document.getElementById('search'), tabs: document.getElementById('type-tabs'),
  grid: document.getElementById('item-grid'), empty: document.getElementById('empty-state'),
  toggle: document.getElementById('filter-toggle'), filters: document.getElementById('filters'),
  seasons: document.getElementById('season-options'), brand: document.getElementById('brand-filter'),
  filterCount: document.getElementById('filter-count'), clear: document.getElementById('clear-filters'),
  notice: document.getElementById('preview-notice')
};

const normalize = value => String(value || '').toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
const esc = value => String(value || '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const notice = message => { elements.notice.textContent = message; elements.notice.hidden = false; clearTimeout(notice.timer); notice.timer = setTimeout(() => { elements.notice.hidden = true; }, 3000); };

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
    const seasonMatch = !selectedSeasons.size || item.seasons.some(season => selectedSeasons.has(season));
    const text = normalize([item.name,item.brand,item.color,item.legacyNumber].join(' '));
    return seasonMatch && (!selectedType || item.type === selectedType) && (!selectedBrand || item.brand === selectedBrand) && (!query || text.includes(normalize(query)));
  });
  elements.title.textContent = titleForSeasons();
  document.title = `${elements.title.textContent} — Мой гардероб`;
  elements.count.textContent = `${visible.length} ${visible.length % 10 === 1 && visible.length % 100 !== 11 ? 'вещь' : [2,3,4].includes(visible.length % 10) && ![12,13,14].includes(visible.length % 100) ? 'вещи' : 'вещей'}`;
  elements.empty.textContent = archiveView && !query && !selectedSeasons.size && !selectedType && !selectedBrand ? 'В архиве пока нет вещей.' : 'Ничего не найдено. Измените поиск или фильтры.';
  elements.empty.hidden = visible.length > 0;
  elements.grid.innerHTML = visible.map(item => `<article class="item-card">
    <div class="item-visual">${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.name)}" loading="lazy">` : `<span class="photo-missing">Фото пока нет</span>`}<button type="button" class="item-favorite" aria-label="Отметить как любимое: ${esc(item.name)}" data-action="favorite" data-id="${esc(item.id)}">♡</button></div>
    <div class="item-body"><span class="item-brand">${esc(item.brand)}</span><span class="item-name">${esc(item.name)}</span><span class="item-color">${esc(item.color)}</span><button type="button" class="item-more" aria-label="Действия с вещью: ${esc(item.name)}" aria-expanded="false">⋮</button><div class="item-menu" hidden><button type="button" data-action="replace">Заменить</button><button type="button" data-action="archive">${archiveView ? 'Вернуть' : 'В архив'}</button><button type="button" data-action="delete">Удалить</button></div></div>
  </article>`).join('');
  renderTabs();
  renderFilters();
}

elements.search.addEventListener('input', event => { query = event.target.value; render(); });
elements.tabs.addEventListener('click', event => { const button = event.target.closest('[data-type]'); if (!button) return; selectedType = button.dataset.type; render(); elements.tabs.querySelector('[aria-selected="true"]').scrollIntoView({block:'nearest',inline:'nearest'}); });
elements.seasons.addEventListener('click', event => { const button = event.target.closest('[data-season]'); if (!button) return; const season = button.dataset.season; selectedSeasons.has(season) ? selectedSeasons.delete(season) : selectedSeasons.add(season); render(); });
elements.brand.addEventListener('change', event => { selectedBrand = event.target.value; render(); });
elements.toggle.addEventListener('click', () => { const open = elements.filters.hidden; elements.filters.hidden = !open; elements.toggle.setAttribute('aria-expanded', String(open)); });
elements.clear.addEventListener('click', () => { selectedSeasons.clear(); selectedType = ''; selectedBrand = ''; query = ''; elements.search.value = ''; render(); });
elements.grid.addEventListener('click', event => {
  const more = event.target.closest('.item-more');
  if (more) { const menu = more.nextElementSibling; menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden)); return; }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  if (action.dataset.action === 'replace') notice('Добавление в список покупок станет доступно после подключения сервера.');
  else notice('Это действие станет доступно после подключения сервера.');
});

render();
