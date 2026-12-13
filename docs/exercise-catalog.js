(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const exercise = $('exercise');
  const dialog = $('exerciseCatalog');
  const search = $('exerciseSearch');
  const results = $('exerciseResults');
  const filters = [...dialog.querySelectorAll('[data-practice-filter]')];
  const options = [...exercise.options];
  const storageKey = 'trompeta-favorite-exercises';
  const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('♭', 'b').replaceAll('♯', '#');
  let filter = 'all';
  let favorites = new Set();

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) favorites = new Set(saved);
  } catch {}

  function button(className) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = className;
    return element;
  }

  function addResult(option) {
    const {value, textContent: label} = option;
    const item = document.createElement('li');
    const choose = button('catalog-choose');
    const title = document.createElement('strong');
    const summary = document.createElement('span');
    title.textContent = label;
    summary.textContent = option.dataset.summary;
    choose.append(title, summary);
    if (exercise.value === value) choose.setAttribute('aria-current', 'true');
    choose.onclick = () => {
      if (exercise.value === value) { dialog.close(); return; }
      if (window.Songs.get(location.hash.slice(1))) {
        history.replaceState(null, '', location.pathname + location.search + (window.Songs.get(value) ? '#' + value : ''));
      }
      exercise.value = value;
      exercise.dispatchEvent(new Event('change', {bubbles: true}));
      dialog.close();
    };

    const favorite = button('catalog-favorite');
    favorite.setAttribute('aria-label', 'Favorito: ' + label);
    function updateStar() {
      const saved = favorites.has(value);
      favorite.textContent = saved ? '★' : '☆';
      favorite.setAttribute('aria-pressed', String(saved));
      favorite.title = saved ? 'Quitar de favoritos' : 'Guardar en favoritos';
    }
    updateStar();
    favorite.onclick = () => {
      if (!favorites.delete(value)) favorites.add(value);
      try { localStorage.setItem(storageKey, JSON.stringify([...favorites])); } catch {}
      updateStar();
      if (filter === 'favorites') {
        render();
        filters.find(control => control.dataset.practiceFilter === 'favorites').focus();
      }
    };
    item.append(choose, favorite);
    results.append(item);
  }

  function render() {
    const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    const matches = options.filter(option => {
      if (filter === 'favorites' && !favorites.has(option.value)) return false;
      const group = option.parentElement;
      if (filter !== 'all' && filter !== 'favorites' && filter !== group.dataset.category) return false;
      const {trumpet, concert, summary, search: keywords} = option.dataset;
      const text = normalize([option.textContent, trumpet, concert, summary, keywords, group.label].join(' '));
      return words.every(word => text.includes(word));
    });
    results.replaceChildren();
    matches.forEach(addResult);
    const empty = $('exerciseEmpty');
    empty.hidden = matches.length > 0;
    empty.textContent = filter === 'favorites' && favorites.size === 0
      ? 'Marca un ejercicio con la estrella para guardarlo aquí.'
      : 'Sin resultados. Prueba con otro término o categoría.';
    $('exerciseResultsStatus').textContent = matches.length === 1 ? '1 ejercicio' : matches.length + ' ejercicios';
  }

  function filterResults() {
    render();
    $('exerciseResultsPane').scrollTop = 0;
  }

  for (const control of filters) {
    control.onclick = () => {
      filter = control.dataset.practiceFilter;
      for (const other of filters) other.setAttribute('aria-pressed', String(other === control));
      filterResults();
    };
  }
  search.addEventListener('input', filterResults);
  function updateChoice() {
    const option = exercise.selectedOptions[0];
    $('exerciseCategory').textContent = option.parentElement.label;
    $('exerciseName').textContent = option.textContent;
  }
  updateChoice();
  exercise.addEventListener('change',updateChoice);
  for (const id of ['notationBb','notationC','readerBb','readerC']) {
    $(id).addEventListener('click',updateChoice);
  }
  $('openExercises').onclick = () => {
    search.value = '';
    filters[0].click();
    dialog.showModal();
    if (matchMedia('(pointer: fine)').matches) search.focus();
  };
  // Only dismiss a click that starts and ends on the backdrop.
  function outside(e) {
    const r = dialog.getBoundingClientRect();
    return e.target === dialog && (e.clientX < r.left || e.clientX > r.right ||
      e.clientY < r.top || e.clientY > r.bottom);
  }
  let onBackdrop = false;
  dialog.addEventListener('pointerdown', e => { onBackdrop = outside(e); });
  dialog.addEventListener('click', e => {
    if (onBackdrop && outside(e)) dialog.close();
    onBackdrop = false;
  });
  $('closeExercises').onclick = () => dialog.close();
})();
