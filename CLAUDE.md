# Post-Aipocalypse: project notes for Claude

Don't ask what this project is; work from this file.

## Links
- Play: https://tonyispht.github.io/Post-Aipocalypse/
- Repo: https://github.com/tonyispht/Post-Aipocalypse (branch main; GitHub Pages serves index.html from the root)
- When delivering or updating the game, give the user both links.

## What it is
A 100% code, single-file remake of Afterlight (tonyispht/overgrown): no model, texture or binary files at all. Every model is built in `src/models/` (kit.js helpers; robot, vehicles, prison, doctor, props, signs, camera, pad). Never add asset files; model anything new in code.

First-person explorable post-apocalyptic overgrown city, three.js. Story: an AI destroyed almost everyone and itself, and hundreds of years later the grid comes back on (street and building lights). Seeded procedural district of tall towers you can walk into and climb. Ivy, vines, tall grass that parts as you move, birds, thick fog, wet reflective streets (no rain). A sphere bot sleeps as a dormant ball until a security camera sees the player or the player touches it; then it glows, sounds an alarm, rolls after the player, and (if it catches him) locks him in the prison until he sleeps in the bed. A road leaves the city to the south into a much thicker, darker forest, lined with wrecked cars and road signs. Wrecked cars and a few motorcycles. Four graphics levels; Ultra adds fog light scattering, sun rays, contact shading, thicker grass. Touch controls (left thumb moves, right thumb looks) plus keyboard and mouse.

The game starts in Deep night so the lights coming on look good. The #mood button (cycles Gloaming, Pale morning, Deep night) is hidden at the user's request; sound and full screen live in the menu. Top-left HUD shows total distance walked across all sessions (localStorage `postai-walked-m`, in metres; teleports over 2 m per frame are ignored) and distance out past the city edge (`EDGE`), in feet/miles; `updateDistance` in main.js. Once the player has moved 4 m off the start, his spot (seed, x, y, z, yaw) is saved to localStorage `postai-spot` (not while jailed, napping or climbing); on reload the title button reads "Continue exploring" and `ignite()` puts him back there. New city / Replay clears it. The city edge has no bush wall (removed so the jungle shows), only sparse low rubble.

## Layout
- `index.html`: the BUILT single-file game (about 1.3 MB). Never edit by hand; rebuild and commit it with source changes.
- `page.html`: HTML/CSS shell. `build.mjs` bundles everything into index.html with esbuild.
- `src/`: main.js (renderer, moods, intro story, power-on, game loop, HUD), shared.js (uniforms U, SUN, fog, noise/power GLSL), lights.js (street lamps, skyline, cranes), towers.js, lots.js (seeded layout), ground.js, greens.js and flora.js (ivy, grass), life.js (birds, air), robot.js, wrecks.js (cars, bikes), climb.js (ivy climbing and rooftop descent), cameras.js (security cameras on tower corners; placement is `placeCameras` in lots.js), hq.js (locked security HQ: door slab, pin pad, per-city code, lamp-post note, command-centre interior; `placeHQ` in lots.js picks the tower), feeds.js (live camera feeds drawn to render targets for the monitors), prison.js (also holds the animated doctor who stands and patrols past the cells; the prison cell block as its own scene: fourth camera feed, locked cells, jail collision and bed; geometry and cell layout from models/prison-model.js), forestmap.js (the infinite road and the swamps as pure functions of x,z: `roadX(z)`, `swampAt`, also emitted as GLSL for the ground shader; `setForestSeed`), swamp.js (moving texture window of `swampAt`), wilds.js (streams the forest in 48 m lengths along the road: trees, wrecks, signs, grass, colliders; deterministic per seed) and forest.js (the road signs only; the road surface is drawn by the ground shader in ground.js), camp.js (campfire, bedroll and sleeping; F key and #camp button; time of day advances), the forest trees, shrubs and the road's wrecks are made in `makeScatter` in greens.js, the forest floor in the ground shader), props.js (kerb props, street-name posts with a seeded unique name per street, traffic lights), hqui.js (keypad and note UI), solids.js (props you cannot walk through), materials.js, post.js and ultra.js (post effects), audio.js, worker.js
- Alligators in the swamps: `gators.js` (streams them in and out around the player, culls, plays events), `gator-ai.js` (pure state machine, `cellGator` = which swamp holds one, a function of the seed; timid ones flinch, flee and dive, about 3 in 10 are bold: hiss, charge, bite), `models/gator-model.js` (skinned model kit: shared geometry and skin shader, cheap per-gator skeleton and mixer), `models/gator-gen.js` (builds the body, teeth, claws, eyes in code) and `models/gator-data.js` (skeleton plus idle/walk/attack/hit keyframes; baked curves, not a model file). A bite is `maul()` in main.js: every bite (unlimited) wakes you on the bedroll you last slept on (`postai-bed`, saved when a sleep finishes) or in the city if you never slept, and you walk with a limp (`postai-hurt`, `limpK` drives the bigger camera bob in the frame loop); nothing is reset. A quiet night hint (`nightHintTick`, via `say(..., 8000, true)`) tells you to light a fire and lay out the bedroll, once per dark period. Sizes come from `gatorSize` in gator-ai.js (young about 0.5x, grown about 1x, big up to 2x, rare giants 2.3 to 3.5x). Splashes: `spray.js` (droplet pool), ripples are `vec4` (x, z, start time, size) in the ground shader (`RIPPLES` = 20, a negative delay staggers rings); `splash()` in gators.js throws spray and a run of rings, scaled by size. HUD buttons #fireout (💧) and #pickup (🎒) appear only while a fire is lit / a bedroll is laid out (`campButtons` in main.js; `douse()` and `pickUp()` in camp.js). `npm run test:gator` covers the model and the behaviour.
- `vendor/building-generator/`: the user's Building Generator, copied in.
- `src/rooms.js` (partition walls: corridor plus rooms on every floor, built in `src/tower.js` with the generator output) and `src/tower.js`.
- `test/walk-test.mjs`: a robot walks into and climbs every tower (`npm test`). `test/climb-test.mjs`: a robot climbs ivy to the roof and back down (`npm run test:climb`).

## Key details
- Moods: the `MOODS` array in src/main.js (fog, sky, sun, exposure, lamp strength...). Default comes from localStorage key `afterlight-mood-v2`, default 2 (Deep night). `applyMood()` applies it.
- Power-on: `U.power` uniform and `powerAt` in main.js; lights spread outward from the player's origin.
- Intro text lives in main.js. Seed defaults to 2371 and is stored in localStorage.

## Workflow (saves tokens)
1. add_repo tonyispht/Post-Aipocalypse with push access, then `git clone --depth 1` into /home/claude/post-aipocalypse. Don't pre-check or explore the whole repo.
2. grep src/ for what the user mentions; don't read whole files.
3. `npm install`, edit src/, then `npm run ship` (build plus both tests, compared with `tools/baseline.json`; only NEW failures count, the climb test has known ones).
4. `npm run ship -- "commit message"` builds, tests, commits everything and pushes to main if nothing new broke (`--dry` previews, `--baseline` records new known-good results).
5. Finish with both links and a one-or-two-sentence summary. No long recaps.

## Tools (`tools/`, run through npm)
- `npm run where -- <name>`: print a symbol's source by exact name (partial names list matches); `npm run where -- <file fragment>` outlines a file; no argument outlines everything. Use it instead of reading whole files. `npm run where -- --check` verifies every slice parses.
- `npm run shot -- --at x,z[,y] --heading 90 --pitch -10 --mood 0-2 --quality 0-3 --clean`: headless screenshot of the BUILT game into `shots/` (git-ignored); `--around 4` takes four headings in one run. About 90 s per run because the city must grow first, so batch views. Rebuild first after editing src/.

## Licenses
All models are original code. Building Generator is the user's own (vendor/, own LICENSE.txt). three.js is MIT.
