# Cockpit Starship — maquette LCARS

Maquette statique (HTML/CSS/JS) d’un tableau de bord type Star Trek / LCARS pour illustrer navigation interplanétaire, dialogue IA simulé, survie à bord et journal d’événements. Aucune dépendance externe.

**Livrable du projet Grok Build « Maquette cockpit starship »** — copie complète de la spécification d’origine (`samiriggui-code/ai-vibes` @ `5354a6c`, dossier `examples/starship-cockpit/`).

## Ouvrir en local (une commande)

Depuis ce dossier :

```bash
cd "$(dirname "$0")" && python3 -m http.server 8080
```

Puis ouvrir **http://localhost:8080** dans le navigateur.

Chemin absolu typique sur l’agent store :

```bash
cd /cursor/stores/bc-01a27a97-16ec-7362-bcd7-a9bf67ae5336/docs/starship-cockpit && python3 -m http.server 8080
```

> Éviter `file://` sur `index.html` seul : certains navigateurs bloquent les scripts ; le serveur HTTP local est recommandé.

## Panneaux

| Zone | Rôle |
| --- | --- |
| **Navigation (gauche)** | Carte 2D : Terre au centre, ellipse de transfert vers Mars, vaisseau animé. Indicateurs position, vitesse, carburant, ΔV. Boutons de manœuvre. Bloc **modèle du monde** : état prédit à t+1 h, confiance, ΔV proposé. |
| **Dialogue (centre)** | Terminal de chat avec boutons rapides (état, diagnostic, manœuvre, anomalie). Micro simulé « Parler à l’IA » (écoute 2 s puis transcription fixe). Réponses taguées `[WORLD MODEL]`, `[LLM]`, `[CONTRÔLEUR]`. |
| **Survie (droite)** | Jauges O₂, CO₂, température, eau, énergie. Table des sous-systèmes (NOMINAL / DÉGRADÉ / CRITIQUE). Bouton **Simuler panne**. Prévisions du jumeau numérique sur 6 h. |
| **Journal (bas)** | Fil d’événements horodatés ; alertes en ambre ou rouge. |

## Comportement démo

- Mise à jour globale toutes les **1 s** (jauges, position, anomalies).
- À **T+30 s**, une **fuite O₂** est injectée automatiquement.
- Le bouton **Simuler panne** déclenche aléatoirement : fuite O₂, panne propulseur ou surchauffe.

## Fichiers

- `index.html` — structure et grille CSS
- `style.css` — thème sombre LCARS, responsive
- `script.js` — simulation (`predictState`, `planTransfer`, survie, anomalies, commandes, pannes)

## Archive

Une archive ZIP du même contenu est disponible à côté du dossier `docs/` :

`/cursor/stores/bc-01a27a97-16ec-7362-bcd7-a9bf67ae5336/media/starship-cockpit-lcars.zip`