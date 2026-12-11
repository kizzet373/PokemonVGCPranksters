# Pokemon VGC Pranksters

A React app for organizing Pokemon VGC tournaments, Pokemon notes, and mini-games.

The Damage Calc loads a compact Champions learnset snapshot from `public/data/champions-learnsets.json`. The daily refresh updates it from [Pokemon Showdown's Champions data](https://github.com/smogon/pokemon-showdown/blob/master/data/mods/champions/learnsets.ts). To update it independently, run `npm run sync:champions-learnsets`.
