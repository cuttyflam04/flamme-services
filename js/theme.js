// Chargé avant la page pour éviter un éclair de la mauvaise couleur.
try { const t = localStorage.getItem('flamme.theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) { /* stockage absent */ }
