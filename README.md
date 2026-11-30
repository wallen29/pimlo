# Pimlo

Mes recettes et ma liste de courses, sur le téléphone.

- Enregistrer ses recettes (ingrédients structurés, étapes, photo, tags).
- Choisir les recettes de la semaine avec un nombre de personnes.
- Générer la liste de courses : quantités mises à l'échelle, additionnées, triées par rayon, à cocher au magasin.
- Fonctionne hors connexion et s'installe sur l'écran d'accueil (PWA). Les données restent sur le téléphone (IndexedDB), avec export/import d'une sauvegarde.

## Développement

```bash
npm install
npm run dev      # serveur local
npm test         # tests du moteur de liste de courses
npm run build    # version de production dans dist/
```

Le cœur métier (unités, lecture des lignes d'ingrédients, calcul de la liste) est dans `src/domain/`, sans dépendance à l'interface.
