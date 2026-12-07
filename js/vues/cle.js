// Écran d'entrée : sans clé, on ne voit qu'un passe vide.
import { esc } from '../ui.js';
import { DEPOT } from '../etat.js';

export function rendre(racine, { erreur = '', surCle }) {
  racine.innerHTML = `
  <div class="cle">
    <h1>Le passe est fermé.</h1>
    <p>Colle ta clé GitHub pour allumer les feux. Elle reste sur cet appareil.</p>
    <form id="form-cle">
      <label for="champ-cle" class="aide">Ta clé (elle commence par <code>github_pat_</code>)</label>
      <input id="champ-cle" type="text" autocomplete="off" spellcheck="false" required>
      ${erreur ? `<p class="erreur" role="alert">${esc(erreur)}</p>` : ''}
      <div><button class="btn chaud">Entrer</button></div>
    </form>
    <details class="aide">
      <summary>Créer ma clé (une seule fois, 2 minutes)</summary>
      <ol>
        <li>Ouvre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">la page des clés à accès limité</a> de GitHub.</li>
        <li>Nom : « Flamme Services ». Durée : la plus longue proposée, ou sans expiration.</li>
        <li>Repository access : <b>Only select repositories</b>, puis choisis <b>${esc(DEPOT.depot)}</b>.</li>
        <li>Dans Permissions, clique sur <b>Add permissions</b>, coche <b>Contents</b>, puis règle sa ligne sur <b>Read and write</b> (« Metadata » en lecture seule reste là, c'est normal).</li>
        <li>Génère la clé, copie-la, colle-la ici. Fais pareil une fois sur ton téléphone.</li>
      </ol>
      <p>Cette clé ne donne accès qu'à tes données Flamme Services, rien d'autre sur ton compte.</p>
    </details>
  </div>`;
  racine.querySelector('#form-cle').onsubmit = e => {
    e.preventDefault();
    const v = racine.querySelector('#champ-cle').value.trim();
    if (v) surCle(v);
  };
}
