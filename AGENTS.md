# TOUGE LEGENDS — Agent Handbook (extremely detailed)

You are an AI agent working on **Touge Legends**, an Initial D–themed top-down arcade racing
game. It is a **single-page, zero-build vanilla JS game**: one `index.html`, one `style.css`,
one `game.js` (~8,000 lines). No framework, no bundler, no npm, no tests framework. Everything
below is what you need to work on it correctly without breaking it.

Read this file top to bottom before your first edit. It is long on purpose.

---

## 0. The 60-second version

- Repo: `wwgv9vc64b-cell/touge-legends` (GitHub). Live at
  `https://wwgv9vc64b-cell.github.io/touge-legends/` — GitHub Pages serves **`main`** directly.
  A merge IS a deployment. Never merge; the owner (a school student) clicks Merge himself.
- Deliver work as a branch `vibe/<short-slug>-ab244b` + **draft PR**. The owner merges.
- **In EVERY reply to the owner, include these links** (he navigates by them):
  1. Game: `https://wwgv9vc64b-cell.github.io/touge-legends/`
  2. Offline: `https://raw.githubusercontent.com/wwgv9vc64b-cell/touge-legends/main/offline.html`
  3. Raw game.js: `https://raw.githubusercontent.com/wwgv9vc64b-cell/touge-legends/main/game.js`
  4. Repo: `https://github.com/wwgv9vc64b-cell/touge-legends`
  (Before a PR is merged, the links still point at `main` — say so.)
- `game.js` is the single source of truth. Line numbers in this file are approximate and drift;
  always re-`grep` before editing.
- After ANY change to `game.js` or `style.css`: bump the `?v=` cache-bust in `index.html`
  (§7.4) and rebuild `offline.html` (§7.3). Forgetting these is the #1 recurring mistake —
  the owner sees a stale cached page and reports "it feels the same".
- `node --check game.js` must pass before every commit.

---

## 1. House rules (owner's explicit preferences)

1. **Links every reply.** See §0. Non-negotiable.
2. **Free tools only.** The owner is a school student; no paid services, no API keys that cost
   money. Cloud saves use a free Firebase RTDB with an open rules URL (see §5.9).
3. **Versioning discipline.** Big gameplay/content updates get a version: bump `GAME_VERSION`,
   `BUILD_TAG`, add a `RELEASES` entry in game.js, add a `CHANGELOG.md` entry. Small tweaks /
   fixes / balance passes ship **silently** (no version bump, no changelog). When unsure, ask.
4. **The agent never merges.** The owner clicks Merge on GitHub. Never force-push to `main`,
   never touch branch protection.
5. **Balance philosophy:** things are often "too easy or too hard". Bosses must be *hard, not
   impossible*. When the owner asks to "nerf" an AI, change **visible, mechanical** things
   (cap multipliers, corner speed, throttle maps), not a number buried in one multiplier —
   he cannot tell the difference otherwise (§6.4 explains why he kept saying "it feels the same").
6. **2P mode is the owner's favorite** (he and a friend play 1v1 constantly). Extra design
   effort there is always welcome; he likes polish that matches the main menu's look.
7. He reports bugs casually with typos ("2p road vanished", "it feels the same"). Translate
   them into a concrete repro yourself before coding.

---

## 2. What the game is

### 2.1 Modes

- **Career / Story** — a course ladder of 7 regular mountain passes (plus the secret final
  course Mount Tsubaki). Each course has rivals you beat in order, earning reputation (¥/rep)
  to buy cars in the garage. Beating all rivals unlocks **NG+** (everything harder + rivals
  accept rematches up to "REMATCH LV.5"), and after re-beating everyone *at LV.5* the final
  stage unlocks (Mount Tsubaki + final boss **Shinji Inui**).
- **Bosses** — a post-conquest menu (BOSS RUSH) to re-race the three bosses (Takumi, Bunta,
  Shinji). All three are tuned to the same top-tier difficulty once unlocked.
- **2 Player (split-screen)** — local 1v1, both players on one keyboard. Full parallel car
  simulation (§6.5), VS intro, dual minimaps, per-player corner arrows, CHASE rubber-band
  mode, contact rules (Bump / Clean / None), ghost rematch, podium.
- **Time attack / free run** — solo runs on any unlocked course; ghosts record at `GHOST_INTERVAL`.

### 2.2 Rendering & world model

- 2D `<canvas>`, top-down camera that follows the player car, rotated so the car heads "up"
  the screen (`PLAYER_SCREEN_Y = H * 0.72` puts the player low on screen).
- The road is a polyline: `buildTrackPoints()` turns `TRACK_SETTINGS[cur].segments` into ~2,000+
  points spaced ~1.75 m apart, with left/right edge points (road half-width `ROAD_HALF_WIDTH
  = 4.3`, guardrails at `GUARDRAIL_OFFSET = 2.4`). Camera/track queries (`sampleTrack`,
  `trackPosition`, `getCamera`, `worldToScreen`) interpolate along this polyline by arc length.
- Segment format (in `TRACK_SETTINGS`): `["S", length]` = straight of `length` metres;
  `["T", deltaDegrees, radius]` = arc turning `delta` degrees at `radius` metres. `delta < 0`
  = left, `delta > 0` = right (sign convention used by the corner-arrow HUD).
- Scenery (trees, leaves, buildings, Denny's-style props) is seeded pseudo-randomly from the
  track points at build time; seasons recolor them (`SEASON_ORDER` cycles spring/summer/
  autumn/winter; each course has a fixed season unless overridden).
- Weather: rain reduces grip (grip multiplier ~1.06 slip / brake ~0.85) — take it into
  account when tuning AI corner speeds.

---

## 3. File map

| File | Purpose |
|---|---|
| `index.html` | Single page shell: canvas, screens (title, garage, career, 2P menu…), script/css links **with `?v=` cache-bust** |
| `style.css` | All styling incl. the title menu (owner loves it; match its look for new screens) |
| `game.js` | The entire game (~8,000 lines, IIFE-style, one global namespace) |
| `offline.html` | Self-contained offline build (everything inlined) — **regenerate after every js/css change** (§7.3) |
| `CHANGELOG.md` | Human-readable version history (big updates only) |
| `AGENTS.md` | This file |
| `.agent-notes.md` | Living memory: current state, session log of what every PR did. **Read it, and append a line for every PR you make** |
| `img/` | Sprites (car top-downs, garage panels, favicon). Owner uploads sprites as attachments — save originals somewhere you can re-find them (e.g. `/tmp/agent-files/session-uploads-*/`) |

### 3.1 Key locations in game.js (approximate; re-grep)

```
Constants (SAVE_KEY "touge_arcade_save_v1", GHOST_INTERVAL 0.1, KMH_TO_MPS,
  ROAD_HALF_WIDTH 4.3, GUARDRAIL_OFFSET 2.4, PLAYER_SCREEN_Y)   ~84–96
CARS (garage car list)                                          ~222
COURSES (course ladder)                                         ~240
RIVALS (career rivals; shinji appended after bunta)             ~260
defaultSave() / save schema                                     ~393
courseProgress / ensureCourseUnlocks / courseUnlocked          ~1134–1150
finalStageUnlocked / regularCourses / finalTierRivals          ~1160–1183
secretStage                                                     ~1184
renderCareer (course cards, NG+ card, final-stage card)         ~2126
TRACK_SETTINGS / buildTrackPoints                              ~3436 / ~3761
sampleTrack / trackPosition / getCamera / worldToScreen        ~3867–3938
collideTwoPlayers                                               ~4460
stepTwoPlayerCar / updateDriving2P                             ~4850 / ~4900
updateRival (all AI driving logic)                              ~5363
updateSectionTimes                                              ~5583
drawRoad                                                        ~5664
drawCarTopDown                                                  ~6261
corner-sign HUD logic                                           ~6415
finishRace (career win/loss, rep, defeatedTier)                 ~7414
finishRace2P                                                    ~7540
GAME_VERSION / BUILD_TAG / RELEASES                             ~7950
```

---

## 4. Data tables

### 4.1 Courses (`COURSES`, in ladder order)

| id | name | location | difficulty | length | repRequired |
|---|---|---|---|---|---|
| akina | AKINA DOWNHILL | GUNMA | 1 | 1500 | 0 |
| shomaru | SHOMARU PASS | SAITAMA | 2 | 1650 | 1500 |
| myogi | MYOGI PASS | GUNMA | 3 | 1900 | 6000 |
| usui | USUI PASS | GUNMA | 3 | 2150 | 9000 |
| akagi | AKAGI MOUNTAIN | GUNMA | 3 | 1800 | 14000 |
| irohazaka | IROHAZAKA | TOCHIGI | 4 | 1750 | 18000 |
| happogahara | HAPPOGAHARA | IBARAKI | 5 | 2400 | 22000 |
| tsubaki | MOUNT TSUBAKI | KANAGAWA | 6 | 5500 | 0 |

`tsubaki` has `finalStage: true` (excluded from `regularCourses()` so the unlock gate never
self-blocks) and its base length 5500 already includes the 2P chase extension via
`race.chaseTrack` / `raceCourseLength()` (PR #25). Opponent: shinji. Unlocked only by
`finalStageUnlocked()` (§6.6).

### 4.2 Bosses

| rival | car | role |
|---|---|---|
| takumi | ae86 (Toyota Sprinter Trueno) | first boss, unlocks NG+ |
| bunta | subaru (Impreza 22B STi in garage terms) | second boss |
| shinji | ae86-levin (Sprinter Trueno GT-APEX, "SHINJI INUI") | final boss, difficulty 8, reward ¥100,000, `secret: true`, style `{ perfect: true, chaser: true }` |

All three end up at the same top-tier AI tuning (§6.4) once you reach the boss section.

### 4.3 Cars

`CARS` (~line 222) is the garage buy list — 16 cars, from the ae85 to the 22B and Evo III/IV.
Cars are **bought with reputation**, never won (owner explicitly removed win-to-earn).
`shortName` is the display label everywhere (hero menu, garage, 2P name tags, podium) —
it must be a **car** name, never a racer name (owner request: KENTA'S S15 → SILVIA S15,
TAKUMI'S AE86 → AE86 PROJECT D, BUNTA'S 22B → IMPREZA 22B, SHINJI'S LEVIN → LEVIN AE86).
The start-menu hero label (`#hero-car-name`) always shows the selected car — update it in
`showScreen` if you touch main-menu rendering.
Garage preview art is top-down crops; Evo III (black) and Evo IV (silver) use the owner's
uploaded ink-style panels — original uploads live in `/tmp/agent-files/session-uploads-*/`
(may be gone between sessions; the sprites in `img/` are canonical).

---

## 5. Systems deep dive

### 5.1 Save data (`defaultSave()` ~line 393)

Single localStorage key `touge_arcade_save_v1`, JSON. Schema (non-exhaustive but covers
everything an agent will touch):

```js
{
  rep: number,               // currency for cars
  ownedCars: [...ids],
  currentCar: id,
  upgrades: { carId: { engine, tires, ... levels } },
  courses: { [courseId]: { defeated: bool, bestTime, ... } },
  defeatedTier: { [rivalId]: number },   // highest REMATCH tier beaten (final-stage gate)
  ngPlus: bool,
  rivals: { [rivalId]: { defeated, tier, ... } },
  ghosts: { [courseId]: [{ t, x, y, ang }...] },
  settings: {
    twoPlayer: {
      collisions: 'bump' | 'clean' | 'none',
      chase: bool, chaseHead: bool, chaseChaser: bool,   // CHASE mode toggles
      ghosts: bool                                        // ghost rematch toggle
    },
    ...other settings
  },
  twopCars: { p1: carId, p2: carId },       // remembered 2P picks
  ...
}
```

**Migration rule:** when you add a field, add it to BOTH `defaultSave()` AND the load path
(`loadSave`) so old saves get defaults (`data.x = data.x || {}`). Saves are user-invisible;
never rename an existing field (breaks everyone's progress).

Cloud saves: Firebase RTDB at `https://touge-legends-2c36e-default-rtdb.firebaseio.com`,
6-char upload/download codes, **consume-on-download** (a code works once). Free tier, no auth.

### 5.2 Car physics (the part you'll tune most)

Player and AI share the same integrator (`stepCar`-style update). The feel comes from a
handful of constants — learn these names, the owner's requests map directly onto them:

- `ICE_LATERAL_RETENTION = 0.955` — per-frame retention of lateral velocity in drifts
  (higher = longer slides).
- `STEER_ANGULAR_ACCEL = 10.5` — how fast the car can rotate.
- `THRUST_PULL_FACTOR = 0.95` — throttle force curve.
- Handbrake (2P: SPACE for P1, RIGHT SHIFT for P2) kicks the rear out for drift starts.
- BOOST (1P): hold SHIFT — costs gauge (drains 27%/s, refills 3.5%/s while drifting,
  starts at 100). **Turbo-only**: `stockTurbo` cars boost out of the box, others need a
  TURBO KIT upgrade (LV.1+); `noTurbo` cars (AE86, AE85) can never boost. While boosting,
  handling is penalized (turnRate ×0.92, gripResponse ×0.85) — only for SHIFT boost, never
  for drifting. HUD gauge shows "NO TURBO" for cars without one. 2P has no boost by design.
- Grip/brake multipliers are modulated by weather (§2.2).

Top-down, no suspension model. If a change makes the car "feel the same" (§1.5), you touched a
multiplier that another multiplier cancels out — verify with numbers (§7.2), not by eye.

### 5.3 Track builder

`buildTrackPoints()` (~3761) interprets `TRACK_SETTINGS[courseId].segments` into points.
A course entry: `{ id, name, location, difficulty, length, repRequired, ... , finalStage?,
opponents: [rivalIds] }`. The declared `length` is the *target*; the builder's actual arc
length (~`points.length * spacing`) is what the finish line uses — for tsubaki the target
4000m of segments actually builds ~4274m. When the owner says "make the course X km longer",
add segments (straights and corners), then verify the built length with the harness (§7.2).
2P chase extension: `race.chaseTrack` + `raceCourseLength()` appends extra metres for CHASE
mode (+2.5km; tsubaki +2km... check `raceCourseLength` for current numbers).

`courseTwistFactor(id)` measures corner density; the AI uses it to slow down on twisty
courses (§6.4).

### 5.4 AI / rival driving (`updateRival` ~5363)

The career AI stack, top to bottom (all numbers are the ones the owner has converged on —
don't regress them casually):

1. **Skill base:** each rival has `difficulty` (1–8). Maps to an intended cornering ability
   and line quality.
2. **Corner discipline:** rivals slow into corners when `|curvature|` exceeds a threshold
   (~0.015 of the local track curvature sample) and accel out on exit. Bosses hold higher
   corner-entry speed; regular rivals must *lose* speed in front and must **not gain speed
   in corners** (explicit owner request after Irohazaka massacres).
3. **Twist factor:** `courseTwistFactor` scales corner-speed caps down on twisty tracks
   (Irohazaka/Usui) — this is the fix for "AI can't corner that fast there".
4. **Performance parity:** bosses get power/performance equal to the player's car +5%
   (owner iterated 15% → 5% → parity-with-tools). Never give bosses raw horsepower; their
   edge is cornering + the tools below.
5. **Chase band (rubber-band):** when a boss falls behind, he may run slightly faster
   (multiplier ceiling ~1.04, capped at ~97–102% of player max depending on iteration) to
   "inch back"; when he's >200m ahead he *slows down* until the player is within ~60m.
   Goal: a seesaw battle — owner passes on straights, boss re-passes on corners — **not**
   a boss who dusts you off the line. If a boss still wins the start, his launch/throttle
   off the line is the thing to look at, not top speed.
6. **Apex line (`apexAce`):** bosses target `max(effectiveSpeed, playerMax * 0.90)` through
   the apex and cut to the inside (they can "fly through corners"). Regular rivals cap at
   `min(effSpeed, playerMax * 0.85)`.
7. **Blocking / contact:** Shinji aggressively blocks and bumps near corners when behind or
   side-by-side ("trying anything to win"), with collision hitboxes `5.4 × 1.45` (bigger
   than visual, per owner request). Collision system shared by career and 2P (`collideTwoPlayers`).
8. **Boss abilities:** each boss car has a small flavor ability (e.g. +5% rep earnings) —
   see the RIVALS entries; keep any new ability subtle.

**Why the owner kept saying "it feels the same" (learn this):** an early nerf changed one
multiplier that the chase-band ceiling then cancelled out at race time. Whenever you change
AI balance, write down the *net effective* top speed and corner speed vs the player's car in
the PR body (e.g. "boss corner entry on Irohazaka: was 108% of player max, now 94%"), and
verify with the harness (§7.2) rather than trusting that you edited the right number.

### 5.5 Two-player mode (split-screen)

`stepTwoPlayerCar` / `updateDriving2P` run a second full car sim (~4850/4900). Everything
career has, 2P has in parallel:

- Controls: P1 = WASD + SPACE (handbrake); P2 = arrows + RIGHT SHIFT (handbrake). A combo
  guard prevents browser shortcuts (PR #24 added it after CTRL kept triggering browser save/
  bookmark — that's why handbrake is RIGHT SHIFT, not CTRL; ALT was also rejected).
- Contact rules: `settings.twoPlayer.collisions` = bump / clean / none.
- CHASE mode (`chase`, `chaseHead`, `chaseChaser` toggles, in the **2P settings panel only**,
  not global settings): catch-up assistance so you can't get hopelessly left behind — tuned
  so skill still matters (owner: "not too op, skill mainly matters").
- Ghost rematch (`ghosts` toggle): race a recorded ghost of a previous 2P run so you can
  settle scores while the friend is away.
- UI: VS intro card (both garage previews + names, fades into a 3-2-1 countdown,
  `race.countdownTimer = 2.6` in `startRace2P`), dual minimaps (one per side) with mini
  corner arrows **on both sides** including hairpins, name tags, podium at the end,
  sudden-death pulse when the lead flips late. The 2P menu mirrors the main menu's hero
  styling with garage previews + stats on selectable left/right panels.
- Course list in 2P includes all career courses + tsubaki (map preview shown).

### 5.6 Unlock gates (career)

- `regularCourses()` = every course except `finalStage`.
- `allRivalsDefeated()` counts regular-course rivals only.
- NG+ (`ngPlus`) unlocks after the career ladder; rivals then accept rematches
  (REMATCH LV.1–5). Wins record `data.defeatedTier[rival.id] = max(existing, race.rivalTier)`
  in `finishRace`.
- `finalStageUnlocked()` = ngPlus && all regular rivals beaten && takumi && bunta beaten &&
  every `finalTierRival` (13 of them) has `defeatedTier[id] >= 5`.
- `courseUnlocked('tsubaki')` returns `finalStageUnlocked()`; `ensureCourseUnlocks()` iterates
  regular courses only.
- Career screen shows: course cards (regular), NG+ card, then a purple final-stage card with
  three states — locked ("RIVALS BEATEN AT LV.5: X / 13"), ready ("CHALLENGE SHINJI"),
  conquered (100% + rematch).

### 5.7 HUD / rendering

`drawRoad` (~5664) draws road + edges + guardrails + scenery per frame from camera position;
`drawCarTopDown` (~6261) draws sprites with rotation. Corner arrows (including hairpin
variants) derive from upcoming curvature sign; 2P needs them mirrored on both minimaps.
`updateSectionTimes` (~5583) handles split/section timing displayed during runs.

### 5.8 Versioning & releases

- `GAME_VERSION` ("1.3"), `BUILD_TAG` ("v1.3 TANDEM BATTLE"), `RELEASES` array (~7950), and
  `CHANGELOG.md`. In-game the title shows BUILD_TAG; a releases panel lists RELEASES.
- Past versions: v1.0 launch, v1.1 (2P foundations, 2026-12-14), v1.2 THE LAST MOUNTAIN
  (Tsubaki + Shinji, 2026-12-15), v1.2.x fixes, v1.3 TANDEM BATTLE (full 2P rework),
  v1.4 TUNED ECONOMY (economy rebalance, 2026-12-15), v1.5 TURBO BOOST (turbo-only
  boost, boost handling penalty, price/gate retune, 2026-12-15).
- Silent-fix rule: only bump for content/mode-level updates (§1.3).

### 5.9 External services

- **GitHub Pages** from `main` — deployment = merge.
- **Firebase RTDB** for cloud saves (free tier, open rules, consume-on-download codes).
  If the owner ever reports saves "not syncing", check the RTDB rules URL and code flow first.
- No other services. No analytics. Keep it that way (free + private).

### 5.10 Economy (REBALANCED — read before touching any reward number)

The economy was rebalanced after the owner's save hit ¥500,000 / 768,000 REP and the
progression became skippable. The root cause was **one line**: every race converted drift
score into REP at 40% (`data.totalDriftPoints += race.score * 0.4`) — a 25k-score race was
worth +10,000 REP on top of the win reward. Do not restore that factor. Current design:

**Race payouts (`finishRace`):**
```js
win  money = floor((rival.reward * 0.45 + race.score * 0.005) * tierMul * (1 + carPerk.money))
loss money = floor(80 + race.score * 0.003)
win  rep   = floor((rival.reward * 0.3  * tierMul + race.score * 0.002) * (1 + carPerk.rep))
loss rep   = +40                       // was -400; losses must not stall course gates
tierMul    = 1 + (rivalTier - 1) * 0.15   // REMATCH LV.5 = 1.6x
```
After every non-practice race AND every endless run: `totalDriftPoints += score * 0.05`
(was 0.4 — the inflation source). Endless traffic money: `dist * 0.35` (was 0.6).
Note: the career UI shows `REWARD: rival.reward` — that's the base bounty; the actual
payout is 45% of it plus the small score bonus. That mismatch is intentional display.

**Rival base rewards (¥):** itsuki 700 · iketani 1400 · keisuke 2400 · shingo 2600 ·
wataru 3000 · ryosuke 4000 · takeshi 5000 · mako 5500 · tsuyoshi 6000 · daiki 6500 ·
mako_sayuki 7000 · sudo 8500 · todo 9000 · kai 10000 · smiley 10500 · rival 13000 ·
takumi 25000 · bunta 40000 · shinji 60000.

**Cars:** starter cash 4,000 (was 15,000). Prices (v1.5, ~+15%): ae85 8k, eg6 25k,
rx7 29k, sw20 30k, s13 32k, ek9 39k, fd3s 46k, celica 51k, s15 53k, evo3 55k, r32 60k,
evo4 63k (secrets price 0). REP gates: eg6 5k, s13 6k, rx7 10k, sw20 10k, ek9 15k,
s15 18k, celica 20k, fd3s 20k, r32 24k, evo3 28k, evo4 32k; boss-range secrets
(v1.5): takumi86 500k, b22b 650k, shinji-levin 800k.

**Badges:** one-time money, trimmed to total ~¥100k across all 18 (first_win 1500 …
final_boss 15000, legend 10000). `drift_king` threshold is 50,000 lifetime drift points.

**Verified progression targets (VM simulation, ~95 s races, realistic drift scores):**
- Race 1 vs Itsuki: ~¥375 + first-win badge → AE85 affordable after ~2 races.
- Tires LV1 (¥2,500) affordable from race 2.
- S13 (¥28k): NOT affordable after 9 wins — a meaningful mid-early upgrade (skipping
  is limited to 1–2 cars).
- RX-7 (¥25k / 10k rep): reachable after ~15 wins.
- Happogahara (22,000 rep gate): unlocks mid-career (~35–40k rep by then).
- Boss payouts: Takumi ~¥11.4k/7.6k rep, Bunta ~¥18.2k/12k rep, Shinji ~¥27.2k/18k rep.
- Grinding Itsuki at LV.5 gives ~¥600/win (no early exploit); Shinji LV.5 ~¥43.5k/win is
  the intended endgame farm (nothing left to buy after it except its own car).
- A full clean winning pass through all regular rivals earns ~55k REP vs 22k needed for
  the last course gate — margin covers losses and rematches.

**Save compatibility:** reward/prices are constants only — no schema changes. Old saves
keep their money/REP (inflated or not); owned cars are never re-locked. Boot-time
`checkBadges()` may grant never-earned badge money once on old saves — that is
pre-existing behavior, not a migration bug.

---

## 6. Owner-communication patterns

- He asks "is it playable / is the update out" right after a PR — the game updates **only
  when he merges** (and then hard-refreshes; you should tell him Ctrl+Shift+R).
- "Links everytime please" — attach the §0 links to every reply, no exceptions.
- He compares versions by feel. Give him *concrete, testable* descriptions: "on Usui, the
  boss now brakes 15% earlier into hairpins" beats "tuned AI".
- When he uploads sprites, save the originals (paths under `/tmp/agent-files/session-uploads-*/`)
  and note where, since `/tmp` dies between sessions and he will ask for re-crops.
- Casual tone, no corporate speak, short sentences.

---

## 7. Workflows (exact recipes)

### 7.1 Setup

```bash
gh repo clone wwgv9vc64b-cell/touge-legends /workspace/github__wwgv9vc64b-cell__touge-legends -- --depth 1
cd /workspace/github__wwgv9vc64b-cell__touge-legends
git remote set-branches --add origin <any-branch-you-will-touch>   # single-branch clone!
suffix=$(git config --global vibe.branch-suffix)                   # → ab244b
git checkout -b "vibe/<slug>-$suffix" origin/main
```

Branch naming: `vibe/<short-slug>-ab244b` (suffix from git config). Start from `origin/main`
when HEAD sits on another task's vibe branch.

### 7.2 Verify before committing

```bash
node --check game.js
```

DOM-stubbed smoke boot (the full game runs headless in a VM sandbox; pre-existing stub
warnings for settings/garage/career screens are normal, not errors):

```js
// /tmp/smoke.js — node /tmp/smoke.js  → expect "INIT OK" + the BUILD_TAG banner
const fs=require('fs'),vm=require('vm');
const code=fs.readFileSync('/workspace/github__wwgv9vc64b-cell__touge-legends/game.js','utf8');
const mkEl=()=>new Proxy({},{get:(t,p)=>{
  if(p==='getContext')return()=>new Proxy({},{get:()=>()=>{},set:()=>true});
  if(p==='closest')return()=>null;
  if(p==='addEventListener'||p==='removeEventListener')return()=>{};
  if(p==='style')return{};
  if(p==='classList')return{add(){},remove(){},toggle(){},contains:()=>false};
  if(typeof p==='string'&&p.startsWith('on'))return undefined;
  return mkEl();
},set:()=>true});
const sandbox={document:{getElementById:mkEl,querySelector:mkEl,querySelectorAll:()=>[],
  createElement:mkEl,addEventListener:()=>{},body:mkEl()},window:{},localStorage:{getItem:()=>null,
  setItem(){},removeItem(){}},location:{href:'',search:''},navigator:{},requestAnimationFrame:()=>0,
  performance:{now:()=>0},devicePixelRatio:1,innerWidth:1280,innerHeight:720,addEventListener:()=>{}};
vm.createContext(sandbox);
vm.runInContext(code,sandbox);
console.log('INIT OK');
```

For balance checks, expose internals with `TOUGE_DEBUG` (add
`getTrackCurvature, buildTrackPoints, courseTwistFactor, TRACK_SETTINGS` to the debug export
via a string-replace of the `startTestDrive, endTestDrive, sellCar, toggleFullscreen` line in
a copy of game.js), then measure e.g. effective AI corner speed per course. To measure a
specific 2P/chase track, set `dbg.race.mode = '2p'; dbg.race.chaseTrack = <id>` before
building.

### 7.3 Rebuild `offline.html` (after EVERY game.js/style.css change)

Python recipe — inline `style.css` and `game.js` into `index.html`, drop the external links,
replace the favicon with a base64 data-URI from `img/favicon.png`, retitle to `(Offline)`:

```bash
python3 - <<'PY'
import base64,re
html=open('index.html').read()
css=open('style.css').read()
js=open('game.js').read()
fav=base64.b64encode(open('img/favicon.png','rb').read()).decode()
html=re.sub(r'<link[^>]*style\.css[^>]*>','<style>'+css+'</style>',html)
html=re.sub(r'<script[^>]*game\.js[^>]*></script>','<script>'+js+'</script>',html)
html=re.sub(r'<link[^>]*favicon[^>]*>','<link rel="icon" href="data:image/png;base64,'+fav+'">',html)
html=html.replace('<title>','<title-x>',1)  # keep original title, then:
html=re.sub(r'<title>.*?</title>','<title>Touge Legends (Offline)</title>',html,count=1)
open('offline.html','w').write(html)
PY
```

Verify offline.html contains no remaining `href="style.css"` / `game.js` script tags and is
roughly the sum of its parts in size.

### 7.4 Cache-busting

`index.html` loads `style.css?v=N` and `game.js?v=N`. Bump **both** (they don't have to share
a number, but bumping both is the habit) on any meaningful change. GitHub Pages + the browser
cache WILL serve stale files otherwise; the owner will report "it's the same" and lose an
evening. Current value lives in `index.html` — check, don't assume.

### 7.5 PR workflow

1. Commit small, focused commits: `git add -- <paths>` (never `-A`), `node --check game.js`
   first, offline.html rebuilt if js/css changed.
2. `git push -u origin vibe/<slug>-ab244b` (rebase on `origin/main` first if main moved; after
   a rebase push with `--force-with-lease=<branch> --force-if-includes`).
3. Draft PR via `gh`. Write title/body to files with **python heredocs** (bash heredocs have
   choked on apostrophes before):
   ```bash
   python3 -c "open('/tmp/pr-title.txt','w').write('...')"
   python3 -c "open('/tmp/pr-body.md','w').write('''...''')"
   gh pr create --repo wwgv9vc64b-cell/touge-legends --draft \
     --head vibe/<slug>-ab244b --title "$(cat /tmp/pr-title.txt)" --body-file /tmp/pr-body.md
   ```
4. PR body = Summary bullets + Verification bullets (commands run). Add `Closes #N` only for
   a real tracked issue.
5. After the owner merges: `git fetch origin main`, re-verify state, and note the merge in
   `.agent-notes.md` (session log).
6. **Append one line per PR to the session log in `.agent-notes.md`** — that file is the
   cross-session memory.

### 7.6 Delivery checklist (every PR)

- [ ] `node --check game.js` passes
- [ ] smoke boot prints INIT OK + correct BUILD_TAG
- [ ] `index.html` `?v=` bumped (if js/css changed)
- [ ] `offline.html` rebuilt (if js/css changed)
- [ ] CHANGELOG/GAME_VERSION/RELEASES bumped (only if it's a version release)
- [ ] `.agent-notes.md` session log line
- [ ] No secrets, no unrelated files staged
- [ ] PR created as **draft**, links reported to owner

---

## 8. Known gotchas & history lessons

1. **Cache** — §7.4. The single most common "bug report" is a stale cache.
2. **2P road vanish** (fixed in PR #13): the 2P camera/track draw once drew only P1's slice;
   any change to `drawRoad`/2P rendering must keep both viewports drawing.
3. **Garage art swap** (PR #14/#15): Evo panels were accidentally replaced with top-down
   crops; the ink-drawn panels were restored. Don't "optimize" garage art paths blindly.
4. **CTRL handbrake** (PR #24): CTRL triggers browser shortcuts (save/bookmark); that's why
   P2 handbrake is RIGHT SHIFT with a combo guard. Don't move it back to CTRL/ALT.
5. **Empty-repo rule / merge rule**: never merge, never push to `main`, never force-push
   anything but your own vibe branch (with lease).
6. **AI balance must be *observable*** — see §5.4's warning box. Report net effective
   numbers, verify with the debug harness.
7. **`/tmp` is ephemeral** — smoke.js, verify scripts, and sprite uploads all die with the
   session. Recreate recipes from this file; original sprite uploads may need re-uploads
   from the owner (he knows; the Sakura tree sprite is still pending for this reason).
8. **Photo-upload limits**: the owner sometimes hits upload limits when sending sprites;
   keep original copies when they arrive.

---

## 9. Glossary

- **Touge (峠)** — mountain pass; the game's setting and namesake.
- **NG+** — New Game+, post-career mode with harder rivals and REMATCH tiers.
- **REMATCH LV.5** — the highest rematch tier; beating every regular rival at LV.5 is the
  final-stage gate.
- **defeatedTier** — save field recording the highest tier each rival was beaten at.
- **finalTierRivals** — the 13 regular rivals that must be LV.5-beaten for Tsubaki.
- **BOSS RUSH** — the post-conquest boss section (Takumi, Bunta, Shinji, all top difficulty).
- **CHASE** — 2P catch-up mode with its own toggles in 2P settings.
- **apexAce** — the bosses' apex-cornering AI mode (inside line, high corner speed).
- **BUILD_TAG** — the banner string shown in-game ("v1.3 TANDEM BATTLE").

---

*When you learn something new about this codebase, add it here. This file is the onboarding
for the next agent — keep it alive.*
