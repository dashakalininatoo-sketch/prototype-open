const notice = document.getElementById('preview-notice');
let noticeTimer;
document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const labels = {
      all: 'Все вещи', summer: 'Лето', winter: 'Зима', transition: 'Осень и весна',
      'create-outfit': 'Составить образ', 'my-outfits': 'Мои образы', 'add-wish': 'Добавить вещь в список желаний'
    };
    notice.textContent = `Экран «${labels[link.hash.slice(1)]}» — следующий шаг разработки`;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 3000);
  });
});
