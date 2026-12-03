// Aplica el tema antes de pintar para evitar el destello.
(function () {
  var t = null;
  try {
    t = localStorage.getItem('simcg-tema');
  } catch (e) {}
  if (t !== 'claro' && t !== 'oscuro') {
    t =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'oscuro'
        : 'claro';
  }
  document.documentElement.setAttribute('data-bs-theme', t === 'oscuro' ? 'dark' : 'light');
})();
