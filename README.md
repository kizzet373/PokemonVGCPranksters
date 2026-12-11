# Pokemon VGC Pranksters

A React app for organizing Pokemon VGC tournaments, Pokemon notes, and mini-games.

The Damage Calc loads a compact Champions learnset snapshot from `public/data/champions-learnsets.json`. The daily refresh updates it from [Pokemon Showdown's Champions data](https://github.com/smogon/pokemon-showdown/blob/master/data/mods/champions/learnsets.ts). To update it independently, run `npm run sync:champions-learnsets`.

Damage Calc and Pokemon details load small, preprocessed shards under `public/data/champions-spreads/`. `npm run stats:usage` generates natures for the most-used tournament sets. `npm run sync:champions-spreads` refreshes the top paired spreads from [Smogon's Showdown usage reports](https://www.smogon.com/stats/) and the separately reported ranked Doubles spreads and natures from [MetaRoll](https://metaroll.app/). Both commands are part of the daily refresh. Defaults stay within the active regulation, and usage for a base form is not treated as usage for an individual Mega.
