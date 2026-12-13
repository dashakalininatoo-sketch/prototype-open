let items = window.WARDROBE_ITEMS || [];
const id = new URLSearchParams(location.search).get('id');
let item = items.find(entry => entry.id === id);
let apiReady = false;
const content = document.getElementById('detail-content');
const menu = document.getElementById('detail-menu');
const menuToggle = document.getElementById('detail-menu-toggle');
const confirmDialog = document.getElementById('confirm-delete-dialog');
const noticeBox = document.getElementById('preview-notice');
const backLink = document.querySelector('.detail-back');
const seasonNames = {spring:'Весна',summer:'Лето',autumn:'Осень',winter:'Зима'};
const esc = value => String(value || '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const dateLabel = value => new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', year:'numeric'}).format(new Date(value));
function notice(message) { noticeBox.textContent = message; noticeBox.hidden = false; clearTimeout(notice.timer); notice.timer = setTimeout(() => { noticeBox.hidden = true; }, 3500); }
iosSheet.setup(menu);
iosSheet.setup(confirmDialog);
menu.addEventListener('close', () => menuToggle.setAttribute('aria-expanded', 'false'));

function render() {
  if (!item) {
    content.innerHTML = '<p class="detail-empty">Вещь не найдена. <a href="catalog.html">Вернуться в каталог</a></p>';
    menuToggle.hidden = true;
    return;
  }
  const archived = Boolean(item.archived);
  backLink.href = archived ? 'catalog.html?view=archive' : 'catalog.html';
  backLink.querySelector('span').textContent = archived ? 'Архив' : 'Все вещи';
  menuToggle.hidden = archived;
  document.title = `${item.name} — Мой гардероб`;
  for (const button of menu.querySelectorAll('[data-action]')) {
    button.hidden = archived ? !['restore', 'delete-forever'].includes(button.dataset.action) : !['edit', 'replace-image', 'replace', 'delete'].includes(button.dataset.action);
  }
  content.innerHTML = `<div class="detail-layout"><div class="detail-media">${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.name)}">` : '<span>Фото пока нет</span>'}</div><div class="detail-info"><h1 class="detail-title">${esc(item.name)}</h1><p class="detail-brand">${esc(item.brand)}</p>${archived ? `<p class="detail-archive-note">Вещь удалена из гардероба. Автоматическое удаление — ${item.expiresAt ? dateLabel(item.expiresAt) : 'через 6 месяцев'}.</p>` : ''}<div class="detail-actions">${archived ? '<button class="detail-primary" type="button" data-action="restore">Восстановить</button>' : '<button class="detail-primary" type="button" data-action="outfit">Составить образ</button>'}<button class="detail-favorite" type="button" data-action="favorite" aria-label="${item.favorite ? 'Убрать из любимых' : 'Отметить как любимое'}" aria-pressed="${Boolean(item.favorite)}">${item.favorite ? '♥' : '♡'}</button></div><div class="detail-section-title">ИНФОРМАЦИЯ О ВЕЩИ</div><dl><div class="detail-property"><dt>Тип</dt><dd>${esc(item.typeLabel)}</dd></div><div class="detail-property"><dt>Цвет</dt><dd><span class="color-swatch" aria-hidden="true" style="background:${colorSwatch(item.color)}"></span>${esc(item.color)}</dd></div><div class="detail-property"><dt>Сезон</dt><dd>${item.seasons.length ? item.seasons.map(season => esc(seasonNames[season] || season)).join(', ') : 'Не указан'}</dd></div></dl></div></div><div class="detail-lower"><section><h2>Образы с вещью</h2><p>Пока нет образов с этой вещью.</p></section><section><h2>Заметка</h2><p>Пока нет заметки.</p></section></div>`;
  if (archived) {
    content.querySelector('.detail-favorite').remove();
    const removeButton = document.createElement('button');
    removeButton.className = 'detail-secondary';
    removeButton.type = 'button';
    removeButton.dataset.action = 'delete-forever';
    removeButton.textContent = 'Удалить навсегда';
    content.querySelector('.detail-actions').append(removeButton);
  }
}

async function postAction(action) {
  if (!apiReady) return notice('Откройте карточку через локальный сервер, чтобы сохранить изменения.');
  const endpoint = action === 'delete' ? 'archive' : action;
  try {
    const response = await fetch(`/api/items/${encodeURIComponent(id)}/${endpoint}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(action === 'favorite' ? {favorite:!item.favorite} : {})});
    if (!response.ok) throw new Error();
    item = await response.json();
    if (action === 'delete') history.replaceState(null, '', `detail.html?id=${encodeURIComponent(id)}&view=archive`);
    if (action === 'restore') history.replaceState(null, '', `detail.html?id=${encodeURIComponent(id)}`);
    render();
    if (action === 'delete') notice('Вещь в архиве. Она удалится через 6 месяцев.');
    if (action === 'restore') notice('Вещь восстановлена.');
  } catch { notice('Не удалось сохранить изменение. Попробуйте ещё раз.'); }
}

menuToggle.addEventListener('click', () => { iosSheet.open(menu, menuToggle); menuToggle.setAttribute('aria-expanded', 'true'); });
menu.addEventListener('click', event => {
  const action = event.target.closest('[data-action]');
  if (!action) return;
  iosSheet.close(menu);
  if (action.dataset.action === 'delete-forever') return iosSheet.open(confirmDialog, menuToggle);
  if (['delete', 'restore'].includes(action.dataset.action)) return postAction(action.dataset.action);
  notice(action.dataset.action === 'replace' ? 'Список покупок пока не подключён.' : 'Редактирование пока не подключено.');
});
content.addEventListener('click', event => {
  const action = event.target.closest('[data-action]');
  if (!action) return;
  if (action.dataset.action === 'delete-forever') return iosSheet.open(confirmDialog, action);
  if (['favorite', 'restore'].includes(action.dataset.action)) return postAction(action.dataset.action);
  notice('Конструктор образов — следующий этап разработки.');
});
document.getElementById('confirm-delete').addEventListener('click', async () => {
  if (!apiReady) return notice('Откройте карточку через локальный сервер, чтобы сохранить изменения.');
  try {
    const response = await fetch(`/api/items/${encodeURIComponent(id)}`, {method:'DELETE'});
    if (!response.ok) throw new Error();
    iosSheet.close(confirmDialog);
    location.href = 'catalog.html?view=archive';
  } catch { notice('Не удалось удалить вещь. Попробуйте ещё раз.'); }
});

render();
fetch('/api/items', {cache:'no-store'}).then(response => {
  if (!response.ok) throw new Error();
  return response.json();
}).then(data => { items = data; item = items.find(entry => entry.id === id); apiReady = true; render(); }).catch(() => {});
