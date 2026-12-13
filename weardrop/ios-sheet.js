window.iosSheet = (() => {
  function open(dialog, trigger) {
    dialog._returnFocus = trigger;
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('sheet-open');
  }
  function close(dialog) { if (dialog.open) dialog.close(); }
  function setup(dialog) {
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('[data-sheet-close]')) close(dialog);
    });
    dialog.addEventListener('close', () => {
      document.body.classList.remove('sheet-open');
      dialog._returnFocus?.focus();
    });
    let startY = null;
    dialog.addEventListener('touchstart', event => {
      const scroller = event.target.closest('.ios-sheet-scroll');
      startY = scroller && scroller.scrollTop > 0 ? null : event.touches[0].clientY;
    }, { passive: true });
    dialog.addEventListener('touchend', event => {
      if (startY !== null && event.changedTouches[0].clientY - startY > 75) close(dialog);
      startY = null;
    }, { passive: true });
  }
  return { open, close, setup };
})();
