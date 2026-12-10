// Aplica el tema antes de pintar para evitar el destello. El login siempre es claro.
(function () {
  var t = null;
  try {
    t = localStorage.getItem('simcg-tema');
  } catch (e) {}
  var oscuro = t === 'oscuro' && !/^\/login(\/|$)/.test(location.pathname);
  document.documentElement.setAttribute('data-bs-theme', oscuro ? 'dark' : 'light');
})();
