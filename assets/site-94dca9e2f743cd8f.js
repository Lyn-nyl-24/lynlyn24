(() => {
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const menu = document.querySelector('.menu-button');
  const theme = document.querySelector('.theme-button');
  const mobile = matchMedia('(max-width: 700px)');
  const storageKey = 'notebook:' + new URL('../', document.currentScript.src).pathname + ':theme';

  function setMenu(open) {
    header.toggleAttribute('data-menu-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  function setMobile() {
    menu.hidden = !mobile.matches;
    setMenu(false);
  }
  header.setAttribute('data-enhanced', '');
  setMobile();
  mobile.addEventListener('change', setMobile);
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const reference = document.querySelector('.stacks-reference[open]');
    if (reference) {
      reference.open = false;
      reference.querySelector('summary').focus();
    } else if (header.hasAttribute('data-menu-open')) {
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('click', event => {
    const reference = document.querySelector('.stacks-reference[open]');
    if (reference && !reference.contains(event.target)) reference.open = false;
  });
  function fitReference(reference) {
    const panel = reference.querySelector('.stacks-reference-panel');
    reference.classList.toggle('align-end',
      reference.getBoundingClientRect().left + panel.offsetWidth > root.clientWidth - 12);
  }
  document.addEventListener('toggle', event => {
    if (event.target.open && event.target.matches('.stacks-reference')) fitReference(event.target);
  }, true);
  addEventListener('resize', () => {
    const reference = document.querySelector('.stacks-reference[open]');
    if (reference) fitReference(reference);
  });

  function updateTheme() {
    const dark = root.dataset.theme === 'dark';
    theme.setAttribute('aria-pressed', String(dark));
    theme.firstElementChild.textContent = dark ? '☀' : '☾';
  }
  try {
    const preference = localStorage.getItem(storageKey);
    if (preference === 'light' || preference === 'dark') root.dataset.theme = preference;
  } catch {
    // The theme still works when browser storage is unavailable.
  }
  updateTheme();
  theme.hidden = false;
  theme.addEventListener('click', () => {
    root.dataset.theme = theme.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
    updateTheme();
    try { localStorage.setItem(storageKey, root.dataset.theme); } catch { /* Keep the in-page setting. */ }
  });

  const citationButton = document.querySelector('[data-copy-citation]');
  if (citationButton && navigator.clipboard?.writeText) {
    citationButton.hidden = false;
    citationButton.addEventListener('click', async () => {
      const citation = citationButton.closest('.note-citation');
      const status = citation.querySelector('[role="status"]');
      try {
        await navigator.clipboard.writeText(citation.querySelector('code').textContent);
        status.textContent = 'BibTeX copied.';
      } catch {
        status.textContent = 'Select the BibTeX text above to copy it.';
      }
    });
  }

  const titleSort = document.querySelector('[data-title-sort]');
  if (!titleSort) return;
  const dateSort = document.querySelector('[data-date-sort]');
  const list = document.getElementById(titleSort.getAttribute('aria-controls'));
  const status = document.querySelector('[data-title-status]');
  const entries = Array.from(list.children, element => ({
    element, title: element.querySelector('.note-title').textContent, date: element.dataset.published,
  }));
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  let active;
  let direction;
  function sort(field) {
    direction = active === field ? -direction : field === 'title' ? 1 : -1;
    active = field;
    entries.sort((a, b) => {
      const byTitle = collator.compare(a.title, b.title);
      if (field === 'title') return direction * byTitle;
      if (a.date && b.date) return direction * a.date.localeCompare(b.date) || byTitle;
      return Number(Boolean(b.date)) - Number(Boolean(a.date)) || byTitle;
    });
    list.append(...entries.map(entry => entry.element));
    titleSort.firstElementChild.textContent = field === 'date' ? '↑↓' : direction === 1 ? '↑' : '↓';
    titleSort.setAttribute('aria-label', 'Sort titles ' + (field === 'title' && direction === 1 ? 'Z to A' : 'A to Z'));
    if (dateSort) {
      dateSort.firstElementChild.textContent = field === 'title' ? '↑↓' : direction === 1 ? '↑' : '↓';
      dateSort.setAttribute('aria-label', 'Sort by publication date, ' + (field === 'date' && direction === -1 ? 'oldest first' : 'newest first'));
    }
    status.textContent = field === 'title' ? 'Titles sorted ' + (direction === 1 ? 'A to Z.' : 'Z to A.') :
      'Publication date, ' + (direction === 1 ? 'oldest first.' : 'newest first.');
  }
  titleSort.hidden = false;
  document.querySelector('[data-title-label]').hidden = true;
  titleSort.addEventListener('click', () => sort('title'));
  if (dateSort) {
    dateSort.hidden = false;
    dateSort.setAttribute('aria-label', 'Sort by publication date, newest first');
    document.querySelector('[data-date-label]').hidden = true;
    dateSort.addEventListener('click', () => sort('date'));
  }

})();
