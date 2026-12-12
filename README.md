# Pokemon VGC Pranksters

A React app for organizing Pokemon VGC tournaments, Pokemon notes, and mini-games.

The Damage Calc loads a compact Champions learnset snapshot from `public/data/champions-learnsets.json`. The daily refresh updates it from [Pokemon Showdown's Champions data](https://github.com/smogon/pokemon-showdown/blob/master/data/mods/champions/learnsets.ts). To update it independently, run `npm run sync:champions-learnsets`.

Damage Calc and Pokemon details load small, preprocessed shards under `public/data/champions-spreads/`. `npm run stats:usage` generates natures for the most-used tournament sets. `npm run sync:champions-spreads` refreshes the top paired spreads from [Smogon's Showdown usage reports](https://www.smogon.com/stats/) and the separately reported ranked Doubles spreads and natures from [MetaRoll](https://metaroll.app/). Both commands are part of the daily refresh. Defaults stay within the active regulation, and usage for a base form is not treated as usage for an individual Mega.

When there is no form-specific ladder spread, the refresh can use nature and points from [VGCPastes shared builds via MunchStats](https://www.munchstats.com/teams/), with sample counts shown in the modal. A Mega's top spread can also be inferred from MetaRoll when even assigning every non-Mega build to that spread cannot change its first-place rank. We do not infer a Mega-specific usage percentage.

Team Builder saves Champions Doubles teams to browser local storage without an expiration. Teams stay on the current browser profile and site origin. Showdown text can be shared or imported, and JSON can back up the current team or the entire library.

Damage Calc uses the upstream Smogon Champions engine. Until the Champions fixes are included in a published npm release, `node scripts/vendor-champions-calc.mjs` rebuilds the MIT-licensed bundle from its pinned upstream revision. Move accuracy and descriptions are refreshed from Showdown with `npm run sync:champions-descriptions`.
