// Chargé dans <head>, avant l'affichage, pour éviter un flash de couleur.
// Thème sombre par défaut ; le choix du lecteur est gardé dans son navigateur.
(function () {
  let theme = "sombre";
  try { theme = localStorage.getItem("theme") || theme; } catch { /* stockage bloqué : thème par défaut */ }
  document.documentElement.dataset.theme = theme;
})();
