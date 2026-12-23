(() => {
  const bar = document.querySelector('[data-filter-bar]');
  if (!bar) return;

  const search = document.querySelector<HTMLInputElement>('[data-filter-search]');
  const category = document.querySelector<HTMLSelectElement>('[data-filter-category]');
  const status = document.querySelector('[data-filter-status]');
  const items = Array.from(document.querySelectorAll<HTMLElement>('[data-filter-item]'));
  if (!search || !category || !items.length) return;

  const apply = () => {
    const q = search.value.trim().toLowerCase();
    const c = category.value;
    let visible = 0;

    items.forEach((item) => {
      const hay = (item.dataset.search ?? '').toLowerCase();
      const cat = item.dataset.category ?? '';
      const show = (c === 'all' || c === 'الكل' || cat === c) && (q === '' || hay.includes(q));
      item.classList.toggle('hidden', !show);
      if (show) visible += 1;
    });

    if (status) {
      status.textContent = visible === items.length
        ? `عرض ${items.length} عنصر`
        : `عرض ${visible} من ${items.length} عنصر`;
    }
  };

  search.addEventListener('input', apply);
  category.addEventListener('change', apply);
  apply();
})();

export {};
