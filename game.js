/* =========================================================
   TOUGE LEGENDS — TOP-DOWN ARCADE ENGINE
   Version 3.3 "SOUND + STORY + TRAFFIC"
   - NEW: engine + tire audio and a built-in RACE RADIO
     (15 CC0 eurobeat-style tracks in music/, random song per
     race, starts at GO!, fades near the finish, races only,
     toggleable; optional custom RADIO URL overrides it).
   - NEW: traffic on Endless/Practice (toggle, pays bonus
     money in Endless when ON).
   - NEW: difficulty setting (easy/normal/hard).
   - NEW: manual transmission (E shift up, Q shift down).
   - NEW: test drive any dealer car before buying.
   - NEW: sell owned cars for 60%.
   - NEW: save export/import code in settings.
   - NEW: story intros before first rival battles (real
     Initial D scenes), then the 3-2-1 countdown plays once.
   - NEW: smarter rival AI (looks ahead and brakes for
     corners), difficulty-aware.
   - NEW: Irohazaka jump for the PLAYER and Kai (hairpin-
     triggered, visible air time), JUMP! callout.
   - NEW: 4 secret badges + Bunta gift ceremony (22B STi).
   - NEW: fullscreen button in the header + F key.
   - FIXED: display fit now measures the game frame, caps
     overflow, re-applies when a race opens, works in
     fullscreen. Menus scroll inside the app frame.
   - FIXED: red corner sign appears only before real
     hairpins and clears before you enter the corner.
   - Carried from v3.2: seasons, medals, trophies, paint
     shop, upgrades per car, split screen 2P, ULTRA mode.
   - Seasons: spring (sakura) / summer / fall / winter, 5 min
     each on a real-time 20-minute cycle. Winter snow is a
     full visual overhaul (snow road, tire prints, snow
     piles) with ZERO traction change.
   - Seasonal challengers on Akina: Iketani's S13 (spring),
     Shingo's EG6 (fall), Tsuyoshi's Celica GT-Four (winter).
   - Time Attack, Drift Trials, Endless Downhill.
   - Trophy screen: course medals + achievement badges.
   - Paint shop, 7-line upgrade tree, rotating dealer.
   - Garage & rival car portraits: pixel side-profile art
     (transparent background, per-car paint colors).
   - Rematch difficulty tiers LV.1-5 (Takumi/Bunta exempt).
   - ULTRA graphics mode: headlight cones that cars block,
     exhaust & boost flames, snow spray, seasonal debris,
     rain ripples, redline flash, victory confetti.
   - Winter: cars carve a constant tire trail in the snow.
   - Corner sign only for medium/sharp corners, no flicker.
   - HUD: slim progress bar at the bottom, boost gauge moved
     under the minimap on the left.
   - BALANCE: upgrades are per-car, money/REP rewards tuned
     down, upgrade speed bonuses capped (~+10% top speed),
     acceleration tapers near top speed, RPM/gear shifting
     smoothed and realistic.
   - 2 PLAYER: true split screen (P1 left / P2 right), shared
     minimap top-center, P1/P2 labels on each half.
   - SETTINGS: display size presets + fit-to-screen (built
     for an 11.6" Chromebook, scales to any monitor).
   - ULTRA: brighter headlight cones, backfire pops, more
     drift smoke, extra sparks, stronger speed lines.
   - Power Rating shown in pause + results + rival cards.
   - Intro battle cards, season dialogue, real Initial D
     flavored lines, rival AI personalities.
   - Stats screen and Legend License (New Game+).
   Driving physics, car models, save key, courses, menus:
   all preserved from v2.3. index.html / style.css unchanged.
========================================================= */

(() => {
  if (window.TOUGE_LEGENDS_RUNNING) return;
  window.TOUGE_LEGENDS_RUNNING = true;

  const $ = id => document.getElementById(id);
  const canvas = $("gameCanvas");
  const ctx = canvas?.getContext("2d");

  if (!canvas || !ctx) {
    console.error("Touge Legends: gameCanvas was not found.");
    window.TOUGE_LEGENDS_RUNNING = false;
    return;
  }

  const W = canvas.width;
  const H = canvas.height;

  const SAVE_KEY = "touge_arcade_save_v1";
  const GHOST_INTERVAL = 0.1;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const random = (min, max) => Math.random() * (max - min) + min;

  const KMH_TO_MPS = 1 / 3.6;
  const MPH_FACTOR = 0.621371;
  const PIXELS_PER_METER = 18.5;
  const ROAD_HALF_WIDTH = 4.3;
  const GUARDRAIL_OFFSET = 2.4;
  const PLAYER_SCREEN_Y = H * 0.72;

  const moneyText = a => "¥" + Math.floor(a).toLocaleString("en-US");
  const repText = a => Math.floor(a).toLocaleString("en-US") + " REP";

  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    return `${String(mins).padStart(2, "0")}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
  }

  // ---------------------------------------------------------
  // SEASONS — 5 real minutes each, 20-minute cycle
  // ---------------------------------------------------------

  const SEASON_ORDER = ["spring", "summer", "fall", "winter"];
  const SEASON_MS = 300000;
  const SEASON_NAMES = {
    spring: "SPRING · CHERRY BLOSSOMS",
    summer: "SUMMER · CLEAR NIGHTS",
    fall: "FALL · SCATTERED LEAVES",
    winter: "WINTER · SNOW ON THE PASS"
  };
  const SEASON_GRASS = {
    spring: "#2c5231",
    fall: "#54431f",
    winter: "#dfe4e8"
  };
  // Visual-only season tints. Winter never changes grip.
  const AKINA_SEASONAL = {
    spring: ["iketani"],
    fall: ["shingo", "takeshi"],
    winter: ["tsuyoshi"]
  };

  function seasonIndex() {
    return Math.floor(Date.now() / SEASON_MS) % SEASON_ORDER.length;
  }
  let seasonOverride = null;
  function currentSeason() {
    return seasonOverride || SEASON_ORDER[seasonIndex()];
  }
  function seasonLabel() {
    return SEASON_NAMES[currentSeason()];
  }
  function seasonMinutesLeft() {
    return Math.max(1, Math.ceil((SEASON_MS - (Date.now() % SEASON_MS)) / 60000));
  }
  function seasonalRivalsFor(courseId) {
    if (courseId !== "akina") return [];
    return AKINA_SEASONAL[currentSeason()] || [];
  }

  // ---------------------------------------------------------
  // Song library shown in the playlist manager. "on" = in the
  // playlist by default. More tracks get added here as they're
  // picked; the manager lets the player toggle any of them.
  const BGM_LIBRARY = [
    { file: "bgm_35.ogg", label: "Night of Fiyah — kirbyrocket", on: true },
    { file: "bgm_16.ogg", label: "3 AM West End — Kevin MacLeod" },
    { file: "bgm_17.ogg", label: "Chronos — Kevin MacLeod" },
    { file: "bgm_18.ogg", label: "Fireworks — Kevin MacLeod" },
    { file: "bgm_19.ogg", label: "Beat One — Kevin MacLeod" },
    { file: "bgm_20.ogg", label: "Favorite — Kevin MacLeod" },
    { file: "bgm_21.ogg", label: "Hear What They Say — Kevin MacLeod" },
    { file: "bgm_22.ogg", label: "Hippety Hop — Kevin MacLeod" },
    { file: "bgm_23.ogg", label: "Goodnightmare — Kevin MacLeod" },
    { file: "bgm_24.ogg", label: "Night Attack — Kevin MacLeod" },
    { file: "bgm_25.ogg", label: "Energizing — Kevin MacLeod" },
    { file: "bgm_26.ogg", label: "Gotta Keep On Movin — Kevin MacLeod" },
    { file: "bgm_27.ogg", label: "Uberpunch — Kevin MacLeod" },
    { file: "bgm_28.ogg", label: "Jethro on the Run — Kevin MacLeod" },
    { file: "bgm_29.ogg", label: "Downtown Boogie — Kevin MacLeod" },
    { file: "bgm_30.ogg", label: "Burning Trapezoid of Fire — Kevin MacLeod" },
    { file: "bgm_31.ogg", label: "Driving Concern — Kevin MacLeod" },
    { file: "bgm_32.ogg", label: "Funky Energy Loop — Kevin MacLeod" },
    { file: "bgm_33.ogg", label: "Patron Saint of Heists — Kevin MacLeod" },
    { file: "bgm_34.ogg", label: "Shenzhen Nightlife — Kevin MacLeod" }
  ];
  // SETTINGS
  // ---------------------------------------------------------

  function defaultTwoPlayerSettings() {
    return { collisions: "bump", chase: false, chaseHead: 400, chaseChaser: 2, ghosts: true };
  }

  function defaultSettings() {
    return { units: "kmh", minimap: "medium", shake: 1, graphics: "high", displaySize: "fit", screenFill: "native", difficulty: "normal", transmission: "auto", traffic: true, sound: true, music: false, playlist: ["bgm_35.ogg"], customSongs: [], twoPlayer: defaultTwoPlayerSettings() };
  }

  function normalizeSettings(saved) {
    const merged = { ...defaultSettings(), ...(saved || {}) };
    merged.twoPlayer = { ...defaultTwoPlayerSettings(), ...(merged.twoPlayer || {}) };
    if (!["bump", "clean", "none"].includes(merged.twoPlayer.collisions)) merged.twoPlayer.collisions = "bump";
    if (![250, 400, 600].includes(merged.twoPlayer.chaseHead)) merged.twoPlayer.chaseHead = 400;
    if (merged.twoPlayer.chaseChaser !== 1 && merged.twoPlayer.chaseChaser !== 2) merged.twoPlayer.chaseChaser = 2;
    merged.playlist = Array.isArray(merged.playlist)
      ? merged.playlist.filter(f => typeof f === "string" && BGM_LIBRARY.some(t => t.file === f))
      : [...defaultSettings().playlist];
    merged.customSongs = Array.isArray(merged.customSongs)
      ? merged.customSongs.filter(s => s && typeof s.url === "string" && s.url.trim())
      : [];
    if (typeof merged.radioUrl === "string" && merged.radioUrl.trim()) {
      const url = merged.radioUrl.trim();
      if (!merged.customSongs.some(s => s.url === url)) {
        merged.customSongs.push({ name: "Custom radio", url });
      }
      delete merged.radioUrl;
    }
    return merged;
  }
  function speedUnitLabel() {
    return data.settings.units === "mph" ? "MPH" : "KM/H";
  }
  function displaySpeed(kmh) {
    return data.settings.units === "mph" ? kmh * MPH_FACTOR : kmh;
  }
  function minimapZoom() {
    return {
      small:  { ahead: 300, behind: 140 },
      medium: { ahead: 220, behind: 100 },
      large:  { ahead: 160, behind: 75 }
    }[data.settings.minimap] || { ahead: 220, behind: 100 };
  }

  // ---------------------------------------------------------
  // VEHICLES — unlockRival must be beaten, plus REP req.
  // ---------------------------------------------------------

  const CARS = {
    ae86: { id: "ae86", name: "Toyota Sprinter Trueno AE86", shortName: "TRUENO AE86", price: 0, speed: 145, acceleration: 75, handling: 95, drift: 95, color: "#eeeeee", model: "ae86", unlockRival: null, repRequired: 0, noTurbo: true, fourage: true, description: "Lightweight rear-wheel-drive mountain racer." },
    ae85: { id: "ae85", name: "Toyota Corolla Levin AE85", shortName: "AE85 LEVIN", price: 8000, speed: 125, acceleration: 55, handling: 80, drift: 88, color: "#dcdcdc", model: "ae85", unlockRival: "itsuki", repRequired: 0, fourage: true, description: "Slow but honest. Some legends start here." },
    eg6: { id: "eg6", name: "Honda Civic SiR-II EG6", shortName: "CIVIC EG6", price: 25000, speed: 168, acceleration: 86, handling: 94, drift: 72, color: "#d23b34", model: "eg6", unlockRival: "shingo", repRequired: 5000, description: "Rev-happy front-wheel-drive bullet." },
    rx7: { id: "rx7", name: "Mazda RX-7 FC3S", shortName: "RX-7 FC3S", price: 29000, speed: 172, acceleration: 82, handling: 83, drift: 86, color: "#e8e8e8", model: "fc3s", unlockRival: "ryosuke", repRequired: 10000, stockTurbo: true, description: "Balanced rotary-powered sports coupe." },
    sw20: { id: "sw20", name: "Toyota MR2 GT-S SW20", shortName: "MR2 SW20", price: 30000, speed: 178, acceleration: 84, handling: 85, drift: 78, color: "#c23b2e", model: "sw20", unlockRival: "kai", repRequired: 10000, stockTurbo: true, description: "Mid-engine weapon. Best with air under it." },
    s13: { id: "s13", name: "Nissan Silvia S13", shortName: "SILVIA S13", price: 32000, speed: 170, acceleration: 88, handling: 87, drift: 92, color: "#eeeeee", model: "s13", unlockRival: "iketani", repRequired: 6000, description: "A balanced rear-wheel-drive coupe." },
    fd3s: { id: "fd3s", name: "Mazda RX-7 FD3S", shortName: "RX-7 FD3S", price: 46000, speed: 188, acceleration: 90, handling: 90, drift: 82, color: "#f5a623", model: "fd3s", unlockRival: "keisuke", repRequired: 20000, stockTurbo: true, description: "Twin-turbo rotary. Furious, but not unbeatable." },
    ek9: { id: "ek9", name: "Honda Civic Type R EK9", shortName: "CIVIC EK9", price: 39000, speed: 165, acceleration: 90, handling: 96, drift: 75, color: "#ffffff", model: "ek9", unlockRival: "todo", repRequired: 15000, description: "Lightweight FWD hatchback, Todo-school tuned." },
    s15: { id: "s15", name: "Nissan Silvia S15 — Kenta Nakamura Spec", shortName: "SILVIA S15", price: 53000, speed: 190, acceleration: 89, handling: 88, drift: 85, color: "#ff8c1a", model: "s15", unlockRival: "daiki", repRequired: 18000, stockTurbo: true, description: "Kenta Nakamura's street-spec Silvia. Loud, sharp, and always in your mirrors." },
    celica: { id: "celica", name: "Toyota Celica GT-Four", shortName: "CELICA GT-FOUR", price: 51000, speed: 185, acceleration: 88, handling: 89, drift: 70, color: "#3c6e4f", model: "celica", unlockRival: "tsuyoshi", repRequired: 20000, stockTurbo: true, description: "Turbo AWD rally coupe. Laughs at snow." },
    evo3: { id: "evo3", name: "Mitsubishi Lancer Evolution III", shortName: "LANCER EVO III", price: 55000, speed: 192, acceleration: 93, handling: 91, drift: 70, color: "#24282e", model: "evo3", unlockRival: "sudo", repRequired: 28000, stockTurbo: true, description: "Emperor's rally machine. Cold, precise, brutal." },
    r32: { id: "r32", name: "Nissan Skyline GT-R R32", shortName: "SKYLINE R32", price: 60000, speed: 205, acceleration: 96, handling: 91, drift: 72, color: "#263d77", model: "r32", unlockRival: "takeshi", repRequired: 24000, stockTurbo: true, description: "High-performance AWD coupe. Godzilla." },
    evo4: { id: "evo4", name: "Mitsubishi Lancer Evolution IV", shortName: "LANCER EVO IV", price: 63000, speed: 200, acceleration: 95, handling: 92, drift: 68, color: "#dfe3e6", model: "evo4", unlockRival: "rival", repRequired: 32000, stockTurbo: true, description: "Rally-bred AWD monster that devours switchbacks." },
    takumi86: { id: "takumi86", name: "Toyota Trueno AE86 — Project D Spec", shortName: "AE86 PROJECT D", price: 0, speed: 200, acceleration: 108, handling: 99, drift: 99, color: "#f2f2ee", model: "takumi86", unlockRival: "takumi", repRequired: 500000, secret: true, noTurbo: true, fourage: true, perk: { rep: 0.05, label: "GUTTER TECHNIQUE — +5% REP FROM EVERY RACE" }, description: "Carbon hood, stripped interior, 11,000 RPM. The ghost of Akina." },
    b22b: { id: "b22b", name: "Subaru Impreza 22B STi", shortName: "IMPREZA 22B", price: 0, speed: 215, acceleration: 112, handling: 98, drift: 80, color: "#2b4c9b", model: "b22b", unlockRival: "bunta", repRequired: 650000, secret: true, stockTurbo: true, perk: { money: 0.10, label: "CIGARETTE-BREAK PACE — +10% ¥ FROM EVERY WIN" }, description: "The fastest thing on Akina. Drive it like Bunta: calmly." },
    "shinji-levin": { id: "shinji-levin", name: "Toyota Corolla Levin AE86 — Inui Spec", shortName: "LEVIN AE86", price: 0, speed: 190, acceleration: 97, handling: 99, drift: 93, color: "#eeeeea", model: "shinji-levin", unlockRival: "shinji", repRequired: 800000, secret: true, noTurbo: true, fourage: true, perk: { grip: 0.05, label: "KANAGAWA LINE — +5% CORNERING GRIP" }, description: "Looks completely stock. Isn't. Corner speed that shouldn't be possible — the kid from Kanagawa only loses once." }
  };

  // ---------------------------------------------------------
  // COURSES
  // ---------------------------------------------------------

  const COURSES = {
    akina: { id: "akina", name: "AKINA DOWNHILL", location: "GUNMA, JAPAN", difficulty: 1, length: 1500, repRequired: 0, description: "The legendary home mountain.", opponents: ["itsuki", "keisuke", "ryosuke"], sky: "#182b48", grass: "#183b25", road: "#353535" },
    shomaru: { id: "shomaru", name: "SHOMARU PASS", location: "SAITAMA, JAPAN", difficulty: 2, length: 1650, repRequired: 1500, description: "A narrow, technical mountain pass.", opponents: ["wataru", "takeshi", "mako"], sky: "#263b52", grass: "#24402b", road: "#383838" },
    myogi: { id: "myogi", name: "MYOGI PASS", location: "GUNMA, JAPAN", difficulty: 3, length: 1900, repRequired: 6000, description: "The Night Kids' home ground. Corners everywhere.", opponents: ["keisuke", "takeshi", "daiki"], sky: "#2c3f4e", grass: "#20402a", road: "#3a3a3a" },
    usui: { id: "usui", name: "USUI PASS", location: "GUNMA, JAPAN", difficulty: 3, length: 2150, repRequired: 9000, description: "Blind sweepers, tight hairpins and cedar walls. Impact Blue territory.", opponents: ["mako_sayuki"], sky: "#2b3f55", grass: "#22412c", road: "#3c3c3c" },
    akagi: { id: "akagi", name: "AKAGI MOUNTAIN", location: "GUNMA, JAPAN", difficulty: 3, length: 1800, repRequired: 14000, description: "The Takahashi brothers' turf. Emperor has arrived.", opponents: ["keisuke", "ryosuke", "sudo"], sky: "#243b50", grass: "#1e3d27", road: "#393939" },
    irohazaka: { id: "irohazaka", name: "IROHAZAKA", location: "TOCHIGI, JAPAN", difficulty: 4, length: 1750, repRequired: 18000, description: "Hairpin stacked on hairpin. Home of the jump.", opponents: ["kai", "sudo"], sky: "#2e4152", grass: "#1f3a26", road: "#373737" },
    happogahara: { id: "happogahara", name: "HAPPOGAHARA", location: "IBARAKI, JAPAN", difficulty: 5, length: 2400, repRequired: 22000, description: "Fast corners and the Todo school's proving ground.", opponents: ["todo", "smiley", "rival"], sky: "#34465b", grass: "#25422b", road: "#414141" },
    tsubaki: { id: "tsubaki", name: "MOUNT TSUBAKI", location: "KANAGAWA, JAPAN", difficulty: 6, length: 5500, repRequired: 0, finalStage: true, description: "The longest pass in the game. Kanagawa's silent ace holds the summit.", opponents: ["shinji"], sky: "#22334d", grass: "#1d3a2c", road: "#383838" }
  };

  const ENDLESS_COURSE = {
    id: "endless", name: "ENDLESS DOWNHILL", location: "PROCEDURAL MOUNTAIN",
    difficulty: 5, length: 30000, opponents: [],
    sky: "#182b48", grass: "#183b25", road: "#353535",
    description: "An infinite mountain. How far can you go?"
  };

  // ---------------------------------------------------------
  // RIVALS
  // ---------------------------------------------------------

  const RIVALS = {
    itsuki: { id: "itsuki", name: "ITSUKI", car: "AE85 LEVIN", carId: "ae85", carColor: "#eeeeee", difficulty: 1, aggression: 18, cornering: 27, speed: 123, reward: 700, course: "akina", style: {}, description: "An inexperienced mountain driver learning the basics.", dialogue: { start: "I've been practicing, you know!", taunt: ["My AE85 is faster than you think!", "Wataru-san's tips are finally working!"], pressed: ["Whoa... you're really fast...", "Wait up! That's not fair!"], overtake: "I'm actually ahead?! YES!", overtaken: "Aww, man...", win: "I won! Did everybody see that?!", lose: "Good race! Teach me that sometime, okay?" } },

    keisuke: { id: "keisuke", name: "KEISUKE TAKAHASHI", car: "FD3S RX-7", carId: "fd3s", carColor: "#e9bd35", difficulty: 3, aggression: 80, cornering: 82, speed: 166, reward: 2400, course: "akina", style: {}, description: "An aggressive driver. His FD launches hard, but his temper runs hotter.", dialogue: { start: "Let's see what the Eight-Six can really do.", taunt: ["You're losing already!", "My FD's response is perfect today!", "Is that all you've got?!"], pressed: ["What the—?! Inertia drift?!", "No way... he's faster than me?!", "That cornering... it doesn't make sense!"], overtake: "Out of my way!", overtaken: "Damn it... he got past me!", win: "That's the difference between us. For now.", lose: "Fine... you win this one. Rematch. Anytime." } },

    ryosuke: { id: "ryosuke", name: "RYOSUKE TAKAHASHI", car: "FC3S RX-7", carId: "fc3s", carColor: "#eeeeeb", difficulty: 4, aggression: 63, cornering: 97, speed: 158, reward: 4000, course: "akina", style: {}, description: "A calculated driver who relies on precision and racing theory.", dialogue: { start: "I've already calculated this race. You lose in sector two.", taunt: ["Everything is going according to theory.", "Your line is degrading. I can see it.", "The data never lies.", "You've already lost. It was decided at the start."], pressed: ["Impossible... my calculations didn't allow for this.", "Interesting... recalculating.", "So the variable was you all along."], overtake: "Checkmate.", overtaken: "So that's your answer... noted.", win: "The theory held. It always does.", lose: "A result outside my predictions... how refreshing." } },

    wataru: { id: "wataru", name: "WATARU AKIYAMA", car: "LEVIN AE86 TURBO", carId: "ae86-levin", carColor: "#eeeeea", difficulty: 3, aggression: 79, cornering: 78, speed: 168, reward: 3000, course: "shomaru", style: {}, description: "A technical driver with a turbocharged Levin.", dialogue: { start: "My Eight-Six has a turbo now. Big difference!", taunt: ["Feel that? That's turbo torque!", "This is MY mountain today!"], pressed: ["No way... a stock Eight-Six is faster?!", "You're kidding me..."], overtake: "Turbo power!", overtaken: "Tch... got me.", win: "That's what a turbo does!", lose: "Alright, alright... you just had the better line." } },

    takeshi: { id: "takeshi", name: "TAKESHI NAKAZATO", car: "R32 GT-R", carId: "r32", carColor: "#304d85", difficulty: 4, aggression: 89, cornering: 79, speed: 188, reward: 5000, course: "myogi", style: {}, description: "The Night Kids' leader. Brutal straight-line speed, heavy front end.", dialogue: { start: "Nothing on this mountain out-muscles my GT-R.", taunt: ["You can't match this straight-line speed!", "Give up, you're outclassed!"], pressed: ["How?! My power should be enough!", "He's pulling away from a GT-R?!"], overtake: "Too slow!", overtaken: "No... not my R32...!", win: "Power wins. Every time.", lose: "Power isn't everything... I finally see it." } },

    mako: { id: "mako", name: "MAKO SATO", car: "SIL80", carId: "sil80", carColor: "#526eaa", difficulty: 4, aggression: 82, cornering: 91, speed: 184, reward: 5500, course: "shomaru", style: { lateBrake: true }, description: "A smooth and experienced mountain-pass driver.", dialogue: { start: "Usui style, Shomaru edition. Let's go!", taunt: ["My grip is smoother than yours!", "You can't touch this rhythm!"], pressed: ["He's fast... really fast!", "Sayuki would scream at me right now..."], overtake: "Smooth and clean!", overtaken: "Wow... that was a great pass.", win: "That's Usui for you!", lose: "Amazing... teach me that line sometime!" } },

    mako_sayuki: { id: "mako_sayuki", name: "MAKO & SAYUKI", car: "SILEIGHTY", carId: "sil80", carColor: "#526eaa", difficulty: 4, aggression: 78, cornering: 98, speed: 182, reward: 7000, course: "usui", lineMastery: true, style: { lateBrake: true }, description: "Impact Blue. A thousand runs of Usui — there is no line they don't know.", dialogue: { start: "We've run Usui a thousand times. There's no line we don't know.", taunt: ["We know every corner before we see it!", "This is OUR pass!", "Too slow through the sweeper!"], pressed: ["No one reads Usui faster than us...!", "He knows the pass too?! Sayuki, look out!"], overtake: "Sayuki, hold on!", overtaken: "That line was... perfect.", win: "Nobody beats Impact Blue on Usui!", lose: "Incredible... you read our pass better than we did." } },

    daiki: { id: "daiki", name: "DAIKI NINOMIYA", car: "SILVIA S15", carId: "s15", carColor: "#ff8c1a", difficulty: 4, aggression: 84, cornering: 88, speed: 180, reward: 6500, course: "myogi", style: {}, description: "The orange S15. Fearless, flashy, and quick through every apex.", dialogue: { start: "Orange S15, coming through. Try to keep up.", taunt: ["Too easy!", "You call that a drift?", "Street spec rules!"], pressed: ["Wait, what?! He's faster?!", "No no no, not like this!"], overtake: "Later!", overtaken: "Okay... that was actually sick.", win: "Told you. Too easy.", lose: "Alright, respect. That was clean." } },

    sudo: { id: "sudo", name: "KYOICHI SUDO", car: "LANCER EVOLUTION III", carId: "evo3", carColor: "#24282e", difficulty: 5, aggression: 90, cornering: 93, speed: 196, reward: 8500, course: "akagi", style: { perfect: true }, description: "Emperor's leader. Ruthless, technical grip driving. No showboating.", dialogue: { start: "Emperor takes every mountain. Akagi. Irohazaka. All of them.", taunt: ["Your cornering is a generation behind.", "Grip beats glamour. Every lap.", "This is racing, not a show."], pressed: ["My Evo III... out-cornered...?!", "This is unacceptable!"], overtake: "Move.", overtaken: "Hmph. So you have some technique.", win: "Emperor. Untouchable.", lose: "Take the win... but remember the name Sudo." } },

    kai: { id: "kai", name: "KAI KOGASHIWA", car: "MR2 GT-S SW20", carId: "sw20", carColor: "#3f6fd8", difficulty: 5, aggression: 86, cornering: 92, speed: 190, reward: 10000, course: "irohazaka", jump: true, style: { holdJump: true }, description: "Son of a rally legend. His blue MR2 doesn't corner Irohazaka's hairpins — it flies over them.", dialogue: { start: "Watch the cliffs. You'll only see my taillights... and then my jump.", taunt: ["You can't follow me through here!", "My MR2 flies, yours crawls!"], pressed: ["He's matching my pace?!", "Even without the jump... he's faster?!"], overtake: "Air time!", overtaken: "No way... he took that flat out!", win: "The jump never fails!", lose: "You beat me on the ground. That's scarier." } },

    todo: { id: "todo", name: "TODO SCHOOL ACE", car: "CIVIC TYPE R", carId: "ek9", carColor: "#eeeeee", difficulty: 5, aggression: 88, cornering: 94, speed: 195, reward: 9000, course: "happogahara", style: { perfect: true }, description: "A highly trained driver with flawless, drilled technique.", dialogue: { start: "The Todo school does not lose on public roads.", taunt: ["Your technique is sloppy.", "Every corner, we are faster.", "Amateur."], pressed: ["This speed... in an Eight-Six?! Impossible!", "Recalculate! Recalculate!"], overtake: "Textbook.", overtaken: "That line... flawless execution.", win: "Technique wins. As always.", lose: "A flawless run... the school must hear of this." } },

    smiley: { id: "smiley", name: "TODO SMILEY", car: "CIVIC TYPE R", carId: "ek9", carColor: "#dcdcdc", difficulty: 5, aggression: 94, cornering: 96, speed: 202, reward: 10500, course: "happogahara", style: {}, description: "A fast, grinning attacker who never lifts off the throttle.", dialogue: { start: "Let's both enjoy the drive, shall we?", taunt: ["Catch me if you can!", "I never lift. Not once!"], pressed: ["He never lifts either...!", "What a driver! I love it!"], overtake: "Full send!", overtaken: "Beautiful! Absolutely beautiful!", win: "What a rush! Great battle!", lose: "That was the most fun I've had all year!" } },

    rival: { id: "rival", name: "PRO RACER", car: "LANCER EVO IV", carId: "evo4", carColor: "#dfe3e6", difficulty: 5, aggression: 96, cornering: 98, speed: 212, reward: 13000, course: "happogahara", style: { perfect: true }, description: "A highly skilled opponent with very few weaknesses.", dialogue: { start: "I don't lose to mountain amateurs.", taunt: ["Go home.", "This is professional pace.", "You're out of your depth."], pressed: ["Who is this kid?!", "No amateur drives like this!"], overtake: "Excuse me.", overtaken: "...He's the real deal.", win: "As expected.", lose: "Rematch. I'll be ready next time." } },

    iketani: { id: "iketani", name: "IKETANI", car: "SILVIA S13", carId: "s13", carColor: "#e8e8e8", difficulty: 2, aggression: 62, cornering: 71, speed: 158, reward: 1400, course: "akina", seasonal: "spring", style: {}, description: "SpeedStars' leader. Cherry-blossom nights are when the S13 comes alive.", dialogue: { start: "Petals on the road, an S13 in the mirror. Beautiful night for it.", taunt: ["The SpeedStars don't back down!", "Eight-Six or not, I've got corner nerve!"], pressed: ["He really IS the Akina ghost...!", "My line's falling apart!"], overtake: "S13, on the move!", overtaken: "That was a real downhill pass...", win: "SpeedStars take Akina tonight!", lose: "Ha! That's the downhill I've been chasing. Rematch someday." } },

    shingo: { id: "shingo", name: "SHINGO SHOJI", car: "CIVIC EG6", carId: "eg6", carColor: "#d23b34", difficulty: 3, aggression: 92, cornering: 84, speed: 172, reward: 2600, course: "akina", seasonal: "fall", style: {}, description: "Night Kids' EG6 bully. Loves leaves on the road and you in the wall.", dialogue: { start: "Leaves everywhere tonight. One tap and you'll spin — watch your mirrors.", taunt: ["FWD beats your rolling coin purse!", "A little bump is just racing, right?"], pressed: ["This Eight-Six... it's not normal!", "Stop reading my braking points!"], overtake: "Out of the way, old tech!", overtaken: "What?! This thing's supposed to be slow!", win: "Night Kids rule the fall mountains!", lose: "Tch... get out of here before I wreck you next time." } },

    tsuyoshi: { id: "tsuyoshi", name: "TSUYOSHI", car: "CELICA GT-FOUR", carId: "celica", carColor: "#3c6e4f", difficulty: 4, aggression: 80, cornering: 90, speed: 184, reward: 6000, course: "akina", seasonal: "winter", style: { snowAce: true }, description: "A quiet rally driver who only shows up when it snows. AWD, snow tires, no fear.", dialogue: { start: "Snow? Perfect. This is the only setup my GT-Four was built for.", taunt: ["You're driving on ice with summer tires.", "Snow is just another surface to me."], pressed: ["An Eight-Six, this fast, on snow...?!", "He doesn't lift. Not even in the white stuff!"], overtake: "AWD grip — watch and learn.", overtaken: "...Beautiful car control.", win: "Come back when it snows again.", lose: "On dry roads I'd win. On snow, you were better. Take the win." } },

    takumi: { id: "takumi", name: "TAKUMI FUJIWARA", car: "TRUENO AE86 — CARBON HOOD", carId: "takumi86", carColor: "#f2f2ee", difficulty: 6, aggression: 70, cornering: 99, speed: 200, reward: 25000, course: "akina", secret: true, style: { perfect: true, cornerKing: true }, description: "The ghost of Akina. Carbon hood, stripped weight, 11,000 RPM. He doesn't talk much. He doesn't need to.", dialogue: { start: "...", taunt: ["...", "...The water truck comes first.", "...I don't lose on this downhill."], pressed: ["...You're fast.", "...Who taught you to drive?", "...The gutter. I dropped a tire into the gutter."], overtake: "...", overtaken: "...Nice pass.", win: "...One more time.", lose: "...You beat the Eight-Six. Not many have." } },

    bunta: { id: "bunta", name: "BUNTA FUJIWARA", car: "IMPREZA 22B STi", carId: "b22b", carColor: "#2b4c9b", difficulty: 7, aggression: 85, cornering: 99, speed: 215, reward: 40000, course: "akina", secret: true, style: { perfect: true, lateBrake: true, cornerKing: true }, description: "The man who built the ghost. His blue 22B is the fastest thing Akina has ever seen. Nobody has beaten it. Yet.", dialogue: { start: "Let's see what you've learned, kid.", taunt: ["This is cigarette-break pace.", "You're tensing up. Loosen your grip.", "That's all?", "Faster. Come on."], pressed: ["Oh?", "Not bad... not bad at all.", "So the kid taught you something."], overtake: "Hmph.", overtaken: "There it is.", win: "Go home. Practice more.", lose: "...I haven't driven that hard in years. If you want the 22B, earn the rep and buy it. It's in the dealer." } },
    shinji: { id: "shinji", name: "SHINJI INUI", car: "COROLLA LEVIN AE86", carId: "ae86-levin", carColor: "#eeeeea", difficulty: 8, aggression: 58, cornering: 99, speed: 190, reward: 60000, course: "tsubaki", secret: true, style: { perfect: true, chaser: true, cornerKing: true }, description: "Kanagawa's silent ace. A quiet kid in a white Levin that is nothing special — he is. He doesn't brake for corners. He waits for you to make the mistake.", dialogue: { start: "I'm Shinji. I don't talk much. I drive.", taunt: ["You're slowing down.", "My line is better.", "Is that everything?"], pressed: ["...This is fun.", "You're better than the others.", "I won't lose. Not here."], overtake: "Too slow.", overtaken: "...Fast.", win: "I never lose. That's all.", lose: "...So this is losing. ...It's not bad." } }
  };

  // Season-flavored chatter (original lines, any rival).
  const SEASON_LINES = {
    spring: ["Petals on the racing line tonight.", "Spring on the mountain. Nothing beats it."],
    summer: ["Clear skies, warm asphalt. Perfect grip.", "Summer night runs are the best runs."],
    fall: ["Watch the leaves — they're slick in the corners.", "Fall on the pass. My favorite season."],
    winter: ["Snow on the road. Keep it smooth.", "Cold tires tonight. Feel them out first."]
  };

  const RIVAL_IDLE = ["Let's see what you can do.", "The real battle starts ahead."];

  // ---------------------------------------------------------
  // UPGRADES — 7 lines, LV.5 max, each hits real physics
  // ---------------------------------------------------------

  const UPGRADES = {
    engine: { name: "ENGINE TUNING", price: 3500 },
    turbo: { name: "TURBO KIT", price: 5000 },
    gearbox: { name: "GEARBOX", price: 4000 },
    weight: { name: "WEIGHT REDUCTION", price: 3800 },
    handling: { name: "SUSPENSION", price: 3000 },
    tires: { name: "SPORT TIRES", price: 2500 },
    brakes: { name: "BIG BRAKES", price: 2800 }
  };

  // ---------------------------------------------------------
  // BADGES (achievements with rewards)
  // ---------------------------------------------------------

  const BADGES = [
    { id: "first_win", name: "FIRST VICTORY", desc: "Win your first battle", reward: 1500 },
    { id: "ace", name: "MOUNTAIN ACE", desc: "Win 10 races", reward: 4000 },
    { id: "collector", name: "COLLECTOR", desc: "Own 8 cars", reward: 5000 },
    { id: "drift_king", name: "DRIFT KING", desc: "Bank 50,000 drift points", reward: 6000 },
    { id: "all_mountains", name: "ALL MOUNTAINS", desc: "Beat a rival on every course", reward: 8000 },
    { id: "rain_master", name: "RAIN MASTER", desc: "Win a race in the rain", reward: 2500 },
    { id: "snow_drifter", name: "SNOW DRIFTER", desc: "Win a race during winter", reward: 2500 },
    { id: "endless_10", name: "IRON THROTTLE", desc: "Cover 10,000m in Endless Downhill", reward: 4000 },
    { id: "clean_run", name: "UNTOUCHABLE", desc: "Win without touching a guardrail", reward: 2500 },
    { id: "ghost_slayer", name: "GHOST SLAYER", desc: "Defeat Takumi Fujiwara", reward: 10000 },
    { id: "final_boss", name: "THE FINAL BATTLE", desc: "Defeat Bunta Fujiwara", reward: 15000 },
    { id: "legend", name: "LEGEND LICENSE", desc: "Enter New Game+", reward: 10000 },
    { id: "medalist", name: "MEDALIST", desc: "Earn 9 course medals", reward: 5000 },
    { id: "full_garage", name: "FULL GARAGE", desc: "Own every non-secret car", reward: 10000 },
    { id: "skytouch", name: "SKY TOUCHER", desc: "Hit the Irohazaka jump 10 times", reward: 5000, secret: true },
    { id: "traffic_ace", name: "TRAFFIC TAMER", desc: "Run 3,000m in Endless with traffic on", reward: 4000, secret: true },
    { id: "gearhead", name: "GEAR WIZARD", desc: "Win a race on manual transmission", reward: 3000, secret: true },
    { id: "story_told", name: "THE TOLD STORY", desc: "See every story scene", reward: 2000, secret: true }
  ];

  // ---------------------------------------------------------
  // STORY INTROS — real Initial D scenes, shown once per rival
  // ---------------------------------------------------------

  const STORY_SCENES = {
    itsuki: [
      ["BUNTA", "Take the Eight-Six. Deliver the water like every morning. And don't scratch it."],
      ["PLAYER", "It's just an old panda car, right?"],
      ["BUNTA", "Heh. Run the downhill and find out."]
    ],
    keisuke: [
      ["KEISUKE", "You're the ghost of Akina? My FD3S will erase that rumor tonight!"],
      ["RYOSUKE", "Keisuke... don't underestimate that Eight-Six. It was born for the downhill."],
      ["PLAYER", "Then let's race, red Suns."]
    ],
    ryosuke: [
      ["RYOSUKE", "I've calculated every corner of Akina. The Eight-Six cannot win. It's simple math."],
      ["PLAYER", "Then your math is about to be wrong."],
      ["RYOSUKE", "Interesting. Prove it."]
    ],
    takumi: [
      ["TAKUMI", "..."],
      ["BUNTA", "Kid. Drive it like you're delivering water. Nothing more, nothing less."],
      ["PLAYER", "Understood. The downhill is mine."]
    ],
    bunta: [
      ["BUNTA", "So you beat my son's ghost. Now let's see what you really learned. I'll drive."],
      ["PLAYER", "The Impreza 22B... I've only heard rumors about that car."],
      ["BUNTA", "Rumors don't corner. Drive."]
    ]
  };

  // ---------------------------------------------------------
  // SAVE SYSTEM
  // ---------------------------------------------------------

  function defaultSave() {
    return {
      money: 4000,
      ownedCars: ["ae86"],
      selectedCar: "ae86",
      selectedCourse: "akina",
      selectedRival: "itsuki",
      defeatedRivals: [],
      completedCourses: [],
      unlockedCourses: ["akina"],
      ghosts: {},
      upgrades: { engine: 0, turbo: 0, gearbox: 0, weight: 0, handling: 0, tires: 0, brakes: 0 },
      bestTimes: {},
      records: {},
      settings: defaultSettings(),
      practiceRecords: {},
      totalWins: 0,
      totalDriftPoints: 0,
      timeAttack: {},
      medals: {},
      badges: {},
      paint: {},
      stats: { races: 0, km: 0, earned: 0, carRaces: {}, jumps: 0 },
      endlessBest: { dist: 0, car: null },
      rematchTier: {},
      defeatedTier: {},
      carUpgrades: { ae86: { engine: 0, turbo: 0, gearbox: 0, weight: 0, handling: 0, tires: 0, brakes: 0 } },
      ngPlus: false,
      flagRainWin: false,
      flagSnowWin: false,
      flagCleanWin: false,
      flagManualWin: false,
      storySeen: {}
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      const saved = JSON.parse(raw);
      const defaults = defaultSave();
      const merged = {
        ...defaults,
        ...saved,
        upgrades: { ...defaults.upgrades, ...(saved.upgrades || {}) },
        settings: normalizeSettings(saved.settings),
        ghosts: saved.ghosts || {},
        timeAttack: saved.timeAttack || {},
        medals: saved.medals || {},
        badges: saved.badges || {},
        paint: saved.paint || {},
        stats: { ...defaults.stats, ...(saved.stats || {}) },
        endlessBest: saved.endlessBest || { dist: 0, car: null },
        storySeen: saved.storySeen || {},
        rematchTier: saved.rematchTier || {},
        defeatedTier: saved.defeatedTier || {},
        twopCars: saved.twopCars || {}
      };
      ["ownedCars", "defeatedRivals", "completedCourses"].forEach(k => {
        if (!Array.isArray(merged[k])) merged[k] = defaults[k];
      });
      if (!Array.isArray(merged.unlockedCourses) || !merged.unlockedCourses.length) {
        merged.unlockedCourses = ["akina"];
      }
      if (!["low", "high", "ultra"].includes(merged.settings.graphics)) {
        merged.settings.graphics = "high";
      }
      if (!["easy", "normal", "hard"].includes(merged.settings.difficulty)) {
        merged.settings.difficulty = "normal";
      }
      if (!merged.settings.transmission) merged.settings.transmission = "auto";
      if (!["native", "stretch"].includes(merged.settings.screenFill)) merged.settings.screenFill = "native";
      if (!merged.ownedCars.includes(merged.selectedCar)) {
        merged.selectedCar = merged.ownedCars[0] || "ae86";
      }
      if (saved.carUpgrades && typeof saved.carUpgrades === "object") {
        merged.carUpgrades = {};
        Object.keys(saved.carUpgrades).forEach(carId => {
          if (saved.carUpgrades[carId] && typeof saved.carUpgrades[carId] === "object") {
            merged.carUpgrades[carId] = { ...defaults.upgrades, ...saved.carUpgrades[carId] };
          }
        });
      } else {
        merged.carUpgrades = {};
        (merged.ownedCars || []).forEach(carId => {
          merged.carUpgrades[carId] = { ...(saved.upgrades || defaults.upgrades) };
        });
      }
      return merged;
    } catch (error) {
      console.warn("Save could not be loaded:", error);
      return defaultSave();
    }
  }

  let data = loadSave();

  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error("Save failed:", error);
    }
  }

  window.addEventListener("beforeunload", saveGame);
  window.addEventListener("resize", () => {
    if (typeof applyDisplayScale === "function") applyDisplayScale();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) saveGame();
  });

  // ---------------------------------------------------------
  // AUDIO — engine, tire screech, eurobeat radio (WebAudio,
  // zero files, Chromebook-safe). Settings: sound / music.
  // ---------------------------------------------------------

  const audio = {
    ctx: null, master: null, engine: null, tire: null,
    noiseBuf: null
  };

  function audioReady() {
    if (audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);

      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = "lowpass";
      engFilter.frequency.value = 900;
      const o1 = ctx.createOscillator();
      o1.type = "sawtooth";
      o1.frequency.value = 55;
      const o2 = ctx.createOscillator();
      o2.type = "square";
      o2.frequency.value = 84;
      const o1g = ctx.createGain();
      o1g.gain.value = 0.6;
      const o2g = ctx.createGain();
      o2g.gain.value = 0.22;
      o1.connect(o1g);
      o1g.connect(engFilter);
      o2.connect(o2g);
      o2g.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      o1.start();
      o2.start();

      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const tFilter = ctx.createBiquadFilter();
      tFilter.type = "bandpass";
      tFilter.frequency.value = 1100;
      tFilter.Q.value = 2.2;
      const tGain = ctx.createGain();
      tGain.gain.value = 0;
      noise.connect(tFilter);
      tFilter.connect(tGain);
      tGain.connect(master);
      noise.start();

      audio.ctx = ctx;
      audio.master = master;
      audio.engine = { gain: engGain, filter: engFilter, o1, o2 };
      audio.tire = { gain: tGain, filter: tFilter };
      audio.noiseBuf = noiseBuf;
      loadTurboLoop();
      loadFourageLoop();
      return true;
    } catch (error) {
      return false;
    }
  }

  // TURBO SPOOL — looping sample (music/turbo-spool.mp3), plays only
  // for cars that actually have a turbo: stock-turbo cars (RX-7, EVO,
  // R32, ...) or any non-8-6 car with a TURBO KIT upgrade. The Trueno
  // AE86s stay naturally aspirated (mechanical tuning only). Volume
  // and pitch follow RPM while on the throttle, so it reads as spool.
  const TURBO_SPOOL_FILE = "turbo-spool.mp3";

  function loadTurboLoop() {
    if (!audio.ctx || audio.turbo || audio.turboLoading) return;
    audio.turboLoading = true;
    const ctx = audio.ctx;
    const tryFetch = url => fetch(url).then(res => {
      if (!res.ok) throw new Error("http " + res.status);
      return res.arrayBuffer();
    });
    tryFetch("music/" + TURBO_SPOOL_FILE)
      .catch(() => tryFetch(BGM_BASE + TURBO_SPOOL_FILE))
      .then(buf => ctx.decodeAudioData(buf))
      .then(decoded => {
        if (!audio.ctx) return;
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.playbackRate.value = 0.85;
        src.connect(gain);
        gain.connect(audio.master);
        src.start();
        audio.turbo = { gain, src };
      })
      .catch(() => {
        audio.turboLoading = false;
      });
  }

  // 4A-GE ENGINE SAMPLE — looping recording (music/4age.mp3) layered
  // over the synth engine for the Corolla Levins (car flag `fourage`).
  // Pitch follows RPM so the vvt-i scream climbs with the revs.
  const FOURAGE_FILE = "4age.mp3";

  function loadFourageLoop() {
    if (!audio.ctx || audio.fourage || audio.fourageLoading) return;
    audio.fourageLoading = true;
    const ctx = audio.ctx;
    const tryFetch = url => fetch(url).then(res => {
      if (!res.ok) throw new Error("http " + res.status);
      return res.arrayBuffer();
    });
    tryFetch("music/" + FOURAGE_FILE)
      .catch(() => tryFetch(BGM_BASE + FOURAGE_FILE))
      .then(buf => ctx.decodeAudioData(buf))
      .then(decoded => {
        if (!audio.ctx) return;
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(audio.master);
        src.start();
        audio.fourage = { gain, src };
      })
      .catch(() => {
        audio.fourageLoading = false;
      });
  }

  function ensureAudioStarted() {
    if (!audioReady()) return;
    if (audio.ctx.state === "suspended") {
      audio.ctx.resume();
    }
    if (!audio.turbo) loadTurboLoop();
    if (!audio.fourage) loadFourageLoop();
    syncAudioToggles();
    updateRadio();
  }

  document.addEventListener("keydown", ensureAudioStarted);
  document.addEventListener("pointerdown", ensureAudioStarted);

  function syncAudioToggles() {
    if (!audio.ctx) return;
    if (!data.settings.sound) {
      audio.engine.gain.gain.value = 0;
      audio.tire.gain.gain.value = 0;
      if (audio.turbo) audio.turbo.gain.gain.value = 0;
      if (audio.fourage) audio.fourage.gain.gain.value = 0;
    }
    updateRadio();
  }

  // ---------------------------------------------------------
  // RACE RADIO — built-in CC0 eurobeat-style playlist (music/
  // bgm_XX.ogg). Random song each race, starts the moment the
  // 3-2-1 hits GO!, fades out near the finish line. Plays ONLY
  // on the race screen and ONLY when MUSIC is ON. Songs are
  // managed in Settings → RACE PLAYLIST (add / remove, saved).
  // ---------------------------------------------------------

  // Fallback base for contexts where the relative music/ folder doesn't
  // exist (e.g. Liveweave): jsDelivr CDN mirror of this repo, which
  // serves the audio with correct MIME types.
  const BGM_BASE = "https://cdn.jsdelivr.net/gh/wwgv9vc64b-cell/touge-legends@main/music/";

  function getPlaylistEntries() {
    const playlist = Array.isArray(data.settings.playlist) && data.settings.playlist.length
      ? data.settings.playlist
      : BGM_LIBRARY.filter(t => t.on).map(t => t.file);
    const entries = [];
    BGM_LIBRARY.forEach(track => {
      if (playlist.includes(track.file)) {
        entries.push({ src: "music/" + track.file, label: track.label, builtin: true, file: track.file });
      }
    });
    (Array.isArray(data.settings.customSongs) ? data.settings.customSongs : []).forEach((song, index) => {
      if (song && song.url) entries.push({ src: song.url, label: song.name || "Custom song", builtin: false, index });
    });
    return entries;
  }

  let radioEl = null;

  function radioVolume() {
    let vol = 0.45;
    if (race.mode === "endless" || !race.distance) return vol;
    const len = currentCourse().length || 1;
    const progress = clamp(race.distance / len, 0, 1);
    if (progress > 0.7) vol *= clamp(1 - (progress - 0.7) / 0.25, 0, 1);
    return vol;
  }

  function updateRadio() {
    const onRace = currentScreen === "race-screen" && !!data.settings.music && race.active;
    if (!onRace) {
      if (radioEl) {
        radioEl.pause();
        radioEl = null;
      }
      return;
    }
    if (race.paused || race.finished || race.countdown > 0 || race.radioDone) {
      if (radioEl && !radioEl.paused) radioEl.pause();
      return;
    }
    if (!radioEl) {
      if (race.radioPicked) return;
      const entries = getPlaylistEntries();
      if (!entries.length) {
        return;
      }
      const entry = entries[Math.floor(Math.random() * entries.length)];
      try {
        radioEl = new Audio(entry.src);
        radioEl.loop = true;
        radioEl._entry = entry;
      } catch (error) {
        radioEl = null;
        return;
      }
      race.radioPicked = true;
      radioEl.addEventListener("error", () => {
        if (radioEl && radioEl._entry && radioEl._entry.builtin && !radioEl._fallbackTried) {
          radioEl._fallbackTried = true;
          radioEl.src = BGM_BASE + radioEl._entry.file;
          const p = radioEl.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } else {
          race.radioDone = true;
          if (radioEl) {
            radioEl.pause();
            radioEl = null;
          }
        }
      });
      radioEl.addEventListener("ended", () => {
        race.radioDone = true;
        radioEl = null;
      });
    }
    try {
      radioEl.volume = radioVolume();
    } catch (error) {}
    if (radioEl.paused) {
      const p = radioEl.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  }

  function updateEngineAudio() {
    if (!audio.ctx || !data.settings.sound) return;
    const active = race.active && !race.paused && !race.finished;
    const rpm = race.rpm || 900;
    const t = audio.ctx.currentTime;
    const eng = audio.engine;
    const freq = 36 + (rpm / 8300) * 165;
    eng.o1.frequency.setTargetAtTime(freq, t, 0.03);
    eng.o2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.03);
    eng.filter.frequency.setTargetAtTime(480 + (rpm / 8300) * 2600, t, 0.05);
    const throttle = active && (race.keys.KeyW || race.keys.ArrowUp || race.keys.ArrowDown || race.keys.KeyS);
    const load = active ? (race.speed > 2 ? 0.30 : 0.20) + (throttle ? 0.13 : 0) : 0;
    let engLoad = load;
    const fourage = audio.fourage;
    if (fourage && carHasFourage(data.selectedCar)) {
      const revBand = clamp((rpm - 900) / (8300 - 900), 0, 1);
      fourage.src.playbackRate.setTargetAtTime(0.9 + revBand * 0.35, t, 0.05);
      const sampleGain = active ? 0.30 + (throttle ? 0.24 : 0) + revBand * 0.14 : 0;
      fourage.gain.gain.setTargetAtTime(sampleGain, t, 0.08);
      engLoad = load * 0.4;
    }
    eng.gain.gain.setTargetAtTime(engLoad, t, 0.09);
    const slip = Math.abs(race.slipAngle || 0);
    const screech = active && race.speed > 30 && (race.drifting || slip > 0.12)
      ? Math.min(0.22, Math.max(0, slip - 0.1) * 0.4) * Math.min(1, race.speed / 130)
      : 0;
    audio.tire.gain.gain.setTargetAtTime(screech, t, 0.07);
    const turbo = audio.turbo;
    if (turbo) {
      const spoolBand = clamp((rpm - 900) / (8300 - 900), 0, 1);
      const onThrottle = active && (race.keys.KeyW || race.keys.ArrowUp);
      const spool = onThrottle && carHasTurbo(data.selectedCar)
        ? Math.min(1.4, Math.pow(spoolBand, 0.9) * 1.4)
        : 0;
      turbo.gain.gain.setTargetAtTime(spool, t, 0.06);
      turbo.src.playbackRate.setTargetAtTime(0.85 + spoolBand * 0.5, t, 0.1);
    }
  }

  // ---------------------------------------------------------
  // FULLSCREEN — button in the header + F key anywhere
  // ---------------------------------------------------------

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function isStretchMode() {
    return document.documentElement.classList.contains("touge-stretch");
  }

  function applyScreenFill() {
    const root = document.documentElement;
    root.classList.toggle("touge-stretch", data.settings.screenFill === "stretch");
    let exitBtn = document.getElementById("touge-exit-stretch");
    if (!exitBtn) {
      exitBtn = document.createElement("button");
      exitBtn.id = "touge-exit-stretch";
      exitBtn.type = "button";
      exitBtn.textContent = "\u2715 EXIT STRETCH";
      exitBtn.addEventListener("click", () => setScreenFill("native"));
      (document.body || root).appendChild(exitBtn);
    }
    if (typeof applyDisplayScale === "function") applyDisplayScale();
  }

  function setScreenFill(mode) {
    if (!["native", "stretch"].includes(mode)) mode = "native";
    data.settings.screenFill = mode;
    saveGame();
    const select = $("setting-screenfill");
    if (select) select.value = mode;
    applyScreenFill();
    if (mode === "stretch") showFillToast();
  }

  function showFillToast() {
    const old = document.getElementById("touge-fill-toast");
    if (old) old.remove();
    const toast = document.createElement("div");
    toast.id = "touge-fill-toast";
    toast.innerHTML =
      '<div class="fill-box-title">\u25A3 SCREEN FILL: STRETCH</div>' +
      '<div class="fill-box-line">THE GAME NOW FILLS YOUR WINDOW</div>' +
      '<div class="fill-box-line dim">PRESS ESC OR "\u2715 EXIT STRETCH" TO GO BACK</div>';
    (document.body || document.documentElement).appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  function toggleFullscreen() {
    const doc = document;
    const el = doc.documentElement;
    if (isFullscreen()) {
      (doc.exitFullscreen || doc.webkitExitFullscreen || (() => {})).call(doc);
      return;
    }
    if (isStretchMode()) {
      setScreenFill("native");
      return;
    }
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    let requested = false;
    if (req) {
      const result = req.call(el);
      requested = true;
      if (result && typeof result.catch === "function") result.catch(() => {});
    }
    setTimeout(() => {
      if (!isFullscreen()) {
        if (!requested || !isStretchMode()) setScreenFill("stretch");
      }
    }, 600);
  }

  function injectFullscreenButton() {
    const profile = document.querySelector(".profile");
    const header = document.querySelector(".arcade-header");
    if (!header || document.getElementById("fullscreen-btn")) return;
    const btn = document.createElement("button");
    btn.id = "fullscreen-btn";
    btn.textContent = "\u26F6 FULLSCREEN";
    btn.title = "Toggle fullscreen (press F anytime)";
    btn.addEventListener("click", toggleFullscreen);
    if (profile && profile.parentNode) {
      profile.parentNode.insertBefore(btn, profile.nextSibling);
    } else {
      header.appendChild(btn);
    }
  }

  ["fullscreenchange", "webkitfullscreenchange"].forEach(name => {
    document.addEventListener(name, () => {
      const btn = document.getElementById("fullscreen-btn");
      if (btn) btn.textContent = isFullscreen() ? "\u26F6 EXIT FULLSCREEN" : "\u26F6 FULLSCREEN";
      if (typeof applyDisplayScale === "function") applyDisplayScale();
    });
  });

  // ---------------------------------------------------------
  // V3.3 STYLE INJECTION — fullscreen button, story overlay,
  // app-frame layout (fits Chromebook 11.6, scrolls menus).
  // Menus keep their current look; this only fixes fit.
  // ---------------------------------------------------------

  function ensureV33Styles() {
    if (document.getElementById("touge-v33-styles")) return;
    const style = document.createElement("style");
    style.id = "touge-v33-styles";
    style.textContent = `
      html, body { height: 100%; }
      body { padding: 0 !important; }
      #game { height: 100vh !important; max-height: 100vh !important; min-height: 0 !important; display: flex !important; flex-direction: column !important; }
      #game > .arcade-header, #game > .site-footer { flex: 0 0 auto; }
      #game > .screen { flex: 1 1 auto; overflow-y: auto; min-height: 0; }
      #game > .site-footer { padding: 8px 30px; }
      .game-container { margin: 0 auto; }
      #fullscreen-btn {
        background: #1c2534; color: #fff; border: 1px solid #455168;
        padding: 9px 13px; font: 10px Orbitron, sans-serif; letter-spacing: 1px;
        cursor: pointer; margin-left: 16px; align-self: center;
      }
      #fullscreen-btn:hover { border-color: #ff8500; color: #ffb35c; }
      #touge-story {
        position: fixed; inset: 0; background: #000; z-index: 10000;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 30px; opacity: 1; transition: opacity .8s; cursor: pointer;
      }
      #touge-story .story-eyebrow { color: #ff8500; font: 10px Orbitron, sans-serif; letter-spacing: 4px; }
      #touge-story .story-line { max-width: 720px; text-align: center; opacity: 0; transform: translateY(10px); transition: opacity .5s, transform .5s; padding: 0 20px; }
      #touge-story .story-line.on { opacity: 1; transform: translateY(0); }
      #touge-story .story-speaker { color: #ff8500; font: 11px Orbitron, sans-serif; letter-spacing: 3px; display: block; margin-bottom: 8px; }
      #touge-story .story-text { color: #f4f5f7; font: 19px Rajdhani, sans-serif; line-height: 1.5; }
      #touge-story .story-skip { position: absolute; bottom: 26px; color: #687487; font: 9px Orbitron, sans-serif; letter-spacing: 2px; }
      :fullscreen, :-webkit-full-screen { background: #05070c !important; }
      html:fullscreen, html:-webkit-full-screen { background: #05070c !important; }
      html:fullscreen body, html:-webkit-full-screen body { background: #05070c !important; margin: 0 !important; }
      html:fullscreen #game, html:-webkit-full-screen #game {
        max-width: none !important; width: 100% !important; margin: 0 !important;
        background: #05070c !important;
      }
      html:fullscreen #game > .arcade-header, html:-webkit-full-screen #game > .arcade-header {
        max-width: none !important; width: 100% !important;
      }
      html:fullscreen .game-container, html:-webkit-full-screen .game-container { margin: 0 auto !important; }
      html:fullscreen #game > .site-footer, html:-webkit-full-screen #game > .site-footer {
        max-width: none !important; width: 100% !important; background: #05070c !important;
      }
      html.touge-stretch, html.touge-stretch body {
        background: #05070c !important; margin: 0 !important; overflow: hidden !important;
      }
      html.touge-stretch #game {
        max-width: none !important; width: 100vw !important; height: 100vh !important;
        margin: 0 !important; background: #05070c !important;
      }
      html.touge-stretch #game > .site-footer { display: none !important; }
      html.touge-stretch #game > .arcade-header { max-width: none !important; width: 100% !important; }
      #touge-exit-stretch {
        display: none; position: fixed; bottom: 14px; right: 16px; z-index: 9998;
        background: #10151d; color: #fff; border: 1px solid #455168; border-radius: 4px;
        padding: 10px 16px; font: 11px Orbitron, sans-serif; letter-spacing: 2px; cursor: pointer;
      }
      #touge-exit-stretch:hover { border-color: #ff8500; color: #ffb35c; }
      html.touge-stretch #touge-exit-stretch { display: block; }
      #touge-fill-toast {
        position: fixed; left: 50%; top: 36%; transform: translateX(-50%); z-index: 9999;
        background: #f2f3f5; color: #14171c; border: 3px solid #14171c; border-radius: 6px;
        box-shadow: 0 12px 44px rgba(0,0,0,.65); padding: 20px 30px; text-align: center;
        font-family: Orbitron, Arial, sans-serif;
      }
      #touge-fill-toast .fill-box-title { font-size: 14px; font-weight: bold; letter-spacing: 3px; margin-bottom: 10px; }
      #touge-fill-toast .fill-box-line { font-size: 10px; letter-spacing: 2px; margin-top: 4px; }
      #touge-fill-toast .fill-box-line.dim { color: #5a6067; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  let storyPlaying = false;

  function maybePlayStory(rivalId, onDone) {
    const scene = STORY_SCENES[rivalId];
    if (!scene) {
      onDone();
      return;
    }
    data.storySeen = data.storySeen || {};
    const firstTime = !data.storySeen[rivalId];
    data.storySeen[rivalId] = true;
    saveGame();
    if (!firstTime) {
      onDone();
      return;
    }
    storyPlaying = true;
    const overlay = document.createElement("div");
    overlay.id = "touge-story";
    overlay.innerHTML =
      '<div class="story-eyebrow">INITIAL D \u00B7 TOUGE LEGENDS</div>' +
      scene.map(([speaker, text]) =>
        `<div class="story-line"><span class="story-speaker">${speaker}</span><span class="story-text">${text}</span></div>`
      ).join("") +
      '<div class="story-skip">CLICK OR PRESS ANY KEY TO SKIP</div>';
    document.body.appendChild(overlay);

    const lines = overlay.querySelectorAll(".story-line");
    const timers = [];
    lines.forEach((line, i) => {
      timers.push(setTimeout(() => line.classList.add("on"), 700 + i * 1700));
    });
    const endTimer = setTimeout(finish, 700 + scene.length * 1700 + 2200);

    function finish() {
      clearTimeout(endTimer);
      timers.forEach(clearTimeout);
      if (!document.body.contains(overlay)) return;
      overlay.style.opacity = "0";
      setTimeout(() => overlay.remove(), 800);
      storyPlaying = false;
      document.removeEventListener("keydown", finish);
      overlay.removeEventListener("click", finish);
      onDone();
    }
    overlay.addEventListener("click", finish);
    document.addEventListener("keydown", finish);
  }

  // ---------------------------------------------------------
  // RACE STATE
  // ---------------------------------------------------------

  const race = {
    active: false, paused: false, finished: false,
    mode: "single", practice: false, solo: false,
    p1CarId: null, p2CarId: null,
    p2: { distance: 0, speed: 0, lateral: 0.9, headingOffset: 0, steering: 0 },
    countdown: 0, countdownTimer: 0,
    resumeCountdown: null, resumeCountdownTimer: 0,
    elapsed: 0, distance: 0, speed: 0,
    gear: 1, rpm: 900,
    steering: 0, headingOffset: 0, lateral: -0.9,
    offroadTimer: 0, railHits: 0,
    rivalDistance: 0, rivalSpeed: 0, rivalLateral: 0.9,
    rivalAttackTimer: 0, rivalAttackCooldown: 5, rivalLine: 0.9,
    bossRush: false,
    rivalJumpTimer: 0, rivalJumpCooldown: 14,
    rivalTier: 1,
    dialogTimer: 0, dialogCooldown: 3, prevGapSign: 0, startLinePending: null,
    intro: null,
    ghost: null, ghostSamples: [], ghostTimer: 0,
    winner: null,
    score: 0, combo: 1, boost: 100,
    drifting: false, boosting: false,
    shake: 0,
    particles: [], tireMarks: [],
    keys: Object.create(null),
    weather: "clear", weatherParticles: [],
    rainChecked: false,
    timeOfDay: "day",
    cliffWallSide: 1, fogBanks: [],
    endlessTrack: null, stopTimer: 0,
    lastTime: 0, animationFrame: null,
    section: 0, sectionStart: 0, sectionTime: 0, bestSection: null,
    lastMessage: "", messageTimer: 0,
    newBadges: []
  };

  let currentScreen = "main-menu";
  let lastResult = null;
  let last2PGhost = null;
  let raceView = "full";

  let pauseOverlay = null;
  let minimapCanvas = null;
  let minimapContext = null;
  let minimapCanvasP1 = null;
  let minimapContextP1 = null;
  let minimapCanvasP2 = null;
  let minimapContextP2 = null;
  let confettiRunning = false;

  // ---------------------------------------------------------
  // DATA HELPERS
  // ---------------------------------------------------------

  function currentCar() {
    return CARS[data.selectedCar] || CARS.ae86;
  }

  function currentCourse() {
    if (race.active && race.mode === "endless") return ENDLESS_COURSE;
    return COURSES[data.selectedCourse] || COURSES.akina;
  }

  function currentRival() {
    return RIVALS[data.selectedRival] || RIVALS.itsuki;
  }

  function ownsCar(id) {
    return data.ownedCars.includes(id);
  }

  function hasDefeated(id) {
    return data.defeatedRivals.includes(id);
  }

  function getCarColor(car) {
    return data.paint[car.id] || car.color;
  }

  function gfxLevel() {
    if (data.settings.graphics === "ultra") return 2;
    if (data.settings.graphics === "high") return 1;
    return 0;
  }

  function upgradesFor(carId) {
    const base = { engine: 0, turbo: 0, gearbox: 0, weight: 0, handling: 0, tires: 0, brakes: 0 };
    const stored = data.carUpgrades && data.carUpgrades[carId];
    return { ...base, ...(stored || {}) };
  }

  function setUpgradeLevel(carId, key, level) {
    if (!data.carUpgrades[carId]) {
      data.carUpgrades[carId] = { engine: 0, turbo: 0, gearbox: 0, weight: 0, handling: 0, tires: 0, brakes: 0 };
    }
    data.carUpgrades[carId][key] = level;
  }

  function carTurboBlocked(carId) {
    return !!(CARS[carId] && CARS[carId].noTurbo);
  }

  function carHasFourage(carId) {
    return !!(CARS[carId] && CARS[carId].fourage);
  }

  function carHasTurbo(carId) {
    if (carTurboBlocked(carId)) return false;
    if (CARS[carId] && CARS[carId].stockTurbo) return true;
    return (upgradesFor(carId).turbo || 0) > 0;
  }

  function courseProgress(id) {
    const course = COURSES[id];
    if (!course) return 0;
    return course.opponents.filter(hasDefeated).length / course.opponents.length;
  }

  function ensureCourseUnlocks() {
    regularCourses().forEach(course => {
      const required = course.repRequired || 0;
      if (data.totalDriftPoints >= required && !data.unlockedCourses.includes(course.id)) {
        data.unlockedCourses.push(course.id);
      }
    });
  }

  function courseUnlocked(id) {
    const course = COURSES[id];
    if (course && course.finalStage) return finalStageUnlocked();
    if (id === "akina") return true;
    return data.unlockedCourses.includes(id);
  }

  function carUnlockedForPurchase(car) {
    if (!car.unlockRival) return true;
    const rivalOk = hasDefeated(car.unlockRival);
    const repOk = data.totalDriftPoints >= (car.repRequired || 0);
    return rivalOk && repOk;
  }

  function regularCourses() {
    return Object.values(COURSES).filter(course => !course.finalStage);
  }

  function finalTierRivals() {
    const ids = [];
    regularCourses().forEach(course => course.opponents.forEach(id => {
      if (RIVALS[id] && !RIVALS[id].secret && !ids.includes(id)) ids.push(id);
    }));
    return ids;
  }

  function finalStageUnlocked() {
    if (!data.ngPlus || !allRivalsDefeated()) return false;
    if (!hasDefeated("takumi") || !hasDefeated("bunta")) return false;
    return finalTierRivals().every(id => (data.defeatedTier[id] || 0) >= 5);
  }

  function allRivalsDefeated() {
    return regularCourses().every(course => course.opponents.every(hasDefeated));
  }

  function secretStage() {
    if (!allRivalsDefeated()) return null;
    if (!hasDefeated("takumi")) return "takumi";
    if (!hasDefeated("bunta")) return "bunta";
    return "done";
  }

  // Power Rating — one number that climbs with per-car upgrades.
  function powerRating(carId, withUpgrades = true) {
    const car = CARS[carId];
    if (!car) return 0;
    const up = withUpgrades ? upgradesFor(carId) : null;
    const bonus = up
      ? (up.engine + up.turbo + up.gearbox + up.weight + up.handling + up.tires + up.brakes) * 14
      : 0;
    return Math.round(car.speed * 3 + car.acceleration * 2.5 + car.handling * 2 + car.drift * 1.5 + bonus);
  }

  // Rotating dealer — one discounted car, rotates with season + day.
  function dealerFeatured() {
    const list = Object.values(CARS).filter(c => !c.secret && c.price > 0);
    const pick = Math.floor(Date.now() / 86400000) + seasonIndex() * 3;
    return list[pick % list.length];
  }

  function dealerPrice(car) {
    const featured = dealerFeatured();
    if (featured && featured.id === car.id) return Math.floor(car.price * 0.7);
    return car.price;
  }

  function carPriceText(car) {
    if (car.price === 0 && car.repRequired > 0) return repText(car.repRequired);
    return moneyText(dealerPrice(car));
  }

  function medalCount() {
    let n = 0;
    Object.values(data.medals).forEach(m => {
      n += (m.time || 0) + (m.drift || 0);
      if (m.clean) n++;
    });
    return n;
  }

  function timePar(course) {
    return course.length / 16;
  }
  function timeMedal(course, t) {
    const par = timePar(course);
    if (t <= par * 0.85) return 3;
    if (t <= par * 1.0) return 2;
    if (t <= par * 1.2) return 1;
    return 0;
  }
  function driftMedal(course, score) {
    if (score >= course.length * 24) return 3;
    if (score >= course.length * 14) return 2;
    if (score >= course.length * 7) return 1;
    return 0;
  }
  const MEDAL_NAMES = ["—", "BRONZE", "SILVER", "GOLD"];
  const MEDAL_ICONS = ["·", "🥉", "🥈", "🥇"];

  function updateMedals(courseId, time, drift, clean) {
    const course = COURSES[courseId];
    if (!course) return null;
    if (!data.medals[courseId]) data.medals[courseId] = {};
    const m = data.medals[courseId];
    const tMedal = time != null ? timeMedal(course, time) : 0;
    const dMedal = drift != null ? driftMedal(course, drift) : 0;
    if (tMedal > (m.time || 0)) m.time = tMedal;
    if (dMedal > (m.drift || 0)) m.drift = dMedal;
    if (clean && !m.clean) m.clean = true;
    return m;
  }

  function checkBadges() {
    const tests = {
      first_win: data.totalWins >= 1,
      ace: data.totalWins >= 10,
      collector: data.ownedCars.length >= 8,
      drift_king: data.totalDriftPoints >= 50000,
      all_mountains: regularCourses().every(c => c.opponents.some(hasDefeated)),
      rain_master: data.flagRainWin,
      snow_drifter: data.flagSnowWin,
      endless_10: (data.endlessBest?.dist || 0) >= 10000,
      clean_run: data.flagCleanWin,
      ghost_slayer: hasDefeated("takumi"),
      final_boss: hasDefeated("bunta"),
      legend: !!data.ngPlus,
      medalist: medalCount() >= 9,
      full_garage: Object.values(CARS).filter(c => !c.secret).every(c => ownsCar(c.id)),
      skytouch: (data.stats.jumps || 0) >= 10,
      traffic_ace: (data.endlessTrafficBest || 0) >= 3000,
      gearhead: !!data.flagManualWin,
      story_told: !!data.storySeen && Object.keys(STORY_SCENES).every(id => data.storySeen[id])
    };
    Object.entries(tests).forEach(([id, ok]) => {
      if (ok && !data.badges[id]) {
        data.badges[id] = true;
        const badge = BADGES.find(b => b.id === id);
        if (badge) {
          data.money += badge.reward;
          race.newBadges.push(badge);
        }
      }
    });
  }

  function getRecord(courseId) {
    return data.records[courseId] || null;
  }

  function updateRecord(courseId, time, drift) {
    const previous = data.records[courseId];
    const result = { newTime: false, newDrift: false, bestTime: time, bestDrift: drift };
    if (!previous) {
      data.records[courseId] = { time, drift: Math.floor(drift) };
      result.newTime = true;
      result.newDrift = true;
    } else {
      if (time < previous.time) {
        previous.time = time;
        result.newTime = true;
      }
      if (drift > previous.drift) {
        previous.drift = Math.floor(drift);
        result.newDrift = true;
      }
      result.bestTime = previous.time;
      result.bestDrift = previous.drift;
    }
    saveGame();
    return result;
  }

  function updateMoney() {
    document.querySelectorAll("#career-money,#garage-money,#money,#cash").forEach(el => {
      el.textContent = moneyText(data.money);
    });
    const repEl = $("profile-rep");
    if (repEl) repEl.textContent = repText(data.totalDriftPoints);
    const careerRep = $("career-rep");
    if (careerRep) careerRep.textContent = repText(data.totalDriftPoints);
  }

  function spendMoney(amount) {
    if (data.money < amount) return false;
    data.money -= amount;
    saveGame();
    updateMoney();
    return true;
  }

  function addMoney(amount) {
    data.money += Math.max(0, Math.floor(amount));
    data.stats.earned += Math.max(0, Math.floor(amount));
    saveGame();
    updateMoney();
  }

  function addReputation(amount) {
    data.totalDriftPoints = Math.max(0, data.totalDriftPoints + Math.floor(amount));
    ensureCourseUnlocks();
    saveGame();
    updateMoney();
  }

  // ---------------------------------------------------------
  // CAR ART — PIXEL SIDE PROFILES (AE86 reference sprite style)
  // ---------------------------------------------------------

  const PIXEL_GRIDS = {
    ae86: [
      "........................KKKKKKKKKKKKKKKKKK..............",
      ".......................KBBBBBBBBBBBBBBBBBBK.............",
      "......................KHHHHKHHHHHHBBHHHKKKBBBBBK........",
      ".....................KHHHHHKHHHHHHBBHHHHKKKBBBBBBK......",
      "....................KHHHHHHKHHHHHHBBHHHHHKKKBBBBBBBK....",
      "........KBBBBBBBBBBKHHHHHHHKHHHHHHBBHHHHHHKKKBBBBBBBBK..",
      ".KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    takumi86: [
      "........................KKKKKKKKKKKKKKKKKK..............",
      ".......................KBBBBBBBBBBBBBBBBBBK.............",
      "......................KHHHHKHHHHHHBBHHHKKKBBBBBK........",
      ".....................KHHHHHKHHHHHHBBHHHHKKKBBBBBBK......",
      "....................KHHHHHHKHHHHHHBBHHHHHKKKBBBBBBBK....",
      "........KBBBBBBBBBBKHHHHHHHKHHHHHHBBHHHHHHKKKBBBBBBBBK..",
      ".KSdddddddSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKBdddddddddddddBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    levin: [
      "........................KKKKKKKKKKKKKKKKKK..............",
      ".......................KBBBBBBBBBBBBBBBBBBK.............",
      "......................KHHHHKHHHHHHBBHHHKKKBBBBBK........",
      ".....................KHHHHHKHHHHHHBBHHHHKKKBBBBBBK......",
      "....................KHHHHHHKHHHHHHBBHHHHHKKKBBBBBBBK....",
      "......KBBBBBKKBBBBBKHHHHHHHKHHHHHHBBHHHHHHKKKBBBBBBBBK..",
      ".KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKLLBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    hatch: [
      ".........................KKKKKKKKKKKKKKKK...............",
      "........................KBBBBBBBBBBBBBBBBK..............",
      ".......................KHHHKHHHHHHBBHHKKKBBBBK..........",
      "......................KHHHHKHHHHHHBBHHHKKKBBBBBK........",
      ".....................KHHHHHKHHHHHHBBHHHHKKKBBBBBBK......",
      "..........KBBBBBBBBBKHHHHHHKHHHHHHBBHHHHHKKKBBBBBBBK....",
      ".KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK...",
      "KKKLLBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg..",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBggg..",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg..",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKggg..",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK..",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    low: [
      "...........................KKKKKKKKKKKKKKKK.............",
      "..........................KBBBBBBBBBBBBBBBBK............",
      ".........................KHHHKHHHHHHHBBHHHKKKBBBK.......",
      "........................KHHHHKHHHHHHHBBHHHHKKKBBBBK.....",
      ".......................KHHHHHKHHHHHHHBBHHHHHKKKBBBBBK...",
      "....KBBBBBBBBBBBBBBBBBKHHHHHHKHHHHHHHBBHHHHHHKKKBBBBBBK.",
      ".KSSSSSSSSSSSSSSggSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBgg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBBgg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBgg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKgg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    fd: [
      "...........................KKKKKKKKKKKKKKKK.............",
      "..........................KBBBBBBBBBBBBBBBBK............",
      ".........................KHHHKHHHHHHHBBHHHKKKBBBK.......",
      "........................KHHHHKHHHHHHHBBHHHHKKKBBBBK.....",
      ".......................KHHHHHKHHHHHHHBBHHHHHKKKBBBBBK...",
      "...KBBBBBBBBBBBBBBBBBBKHHHHHHKHHHHHHHBBHHHHHHKKKBBBBBBK.",
      ".KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKLLBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBgg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBBgg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBgg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKgg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    coupe: [
      ".........................KKKKKKKKKKKKKKKKK..............",
      "........................KBBBBBBBBBBBBBBBBBK.............",
      ".......................KHHHKHHHHHHBBHHHKKKBBBBBK........",
      "......................KHHHHKHHHHHHBBHHHHKKKBBBBBBK......",
      ".....................KHHHHHKHHHHHHBBHHHHHKKKBBBBBBBK....",
      "..........KBBBBBBBBBKHHHHHHKHHHHHHBBHHHHHHKKKBBBBBBBBK..",
      ".KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKLLBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    sedan: [
      "........................KKKKKKKKKKKKKKKKKK..............",
      ".......................KBBBBBBBBBBBBBBBBBBK.............",
      "......................KHHHHKHHHHHHBBHHHKKKBBBBBK........",
      ".....................KHHHHHKHHHHHHBBHHHHKKKBBBBBBK......",
      "....................KHHHHHHKHHHHHHBBHHHHHKKKBBBBBBBK....",
      ".......KBBBBBBBBBBBKHHHHHHHKHHHHHHBBHHHHHHKKKBBBBBBBBK..",
      ".KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKLLBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
    sedanwing: [
      "........................KKKKKKKKKKKKKKKKKK....KKKKKKKKK.",
      ".......................KBBBBBBBBBBBBBBBBBBK.......KK....",
      "......................KHHHHKHHHHHHBBHHHKKKBBBBBK..KK....",
      ".....................KHHHHHKHHHHHHBBHHHKKKBBBBBBBKKK....",
      "....................KHHHHHHKHHHHHHBBHHHKKKBBBBBBBBKK....",
      ".......KBBBBBBBBBBBKHHHHHHHKHHHHHHBBHHHHHHKKKBBBBBBBBK..",
      ".KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKK.",
      "KKKLLBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBKKKBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKggg",
      "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
      "......ttttt................................ttttt........",
      ".....ttrrrtt..............................ttrrrtt.......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      "....ttrgrKgrt............................ttrgrKgrt......",
      "....ttrrrrrtt............................ttrrrrrtt......",
      ".....ttrrrtt..............................ttrrrtt.......",
      "......ttttt................................ttttt........",
    ],
  };

  const PIXEL_COLORS = {
    K: "#101316", H: "#a9b3b8", L: "#f2e6a8", g: "#565d63",
    d: "#17191c", t: "#14171a", r: "#c6ccd0"
  };

  function pixelShade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const cl = v => Math.max(0, Math.min(255, v));
    const r = cl((n >> 16) + amt), g = cl(((n >> 8) & 255) + amt), b = cl((n & 255) + amt);
    return "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
  }

  const pixelArtCache = new Map();

  function carArtPixel(model, color) {
    const key = model + "|" + color;
    if (pixelArtCache.has(key)) return pixelArtCache.get(key);
    const gridName =
      model === "ae86" ? "ae86" :
      model === "takumi86" ? "takumi86" :
      (model === "ae85" || model === "ae86-levin" || model === "shinji-levin") ? "levin" :
      (model === "ek9" || model === "eg6") ? "hatch" :
      (model === "fc3s" || model === "sw20") ? "low" :
      model === "fd3s" ? "fd" :
      (model === "s13" || model === "sil80" || model === "s15" || model === "celica") ? "coupe" :
      (model === "evo3" || model === "evo4") ? "sedanwing" :
      (model === "r32" || model === "b22b") ? "sedan" : "coupe";
    const grid = PIXEL_GRIDS[gridName];
    let url = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    try {
      const scale = 3;
      const canvas = document.createElement("canvas");
      canvas.width = 56 * scale;
      canvas.height = 19 * scale;
      const ctx = canvas.getContext("2d");
      const shade = pixelShade(color, -36);
      for (let y = 0; y < grid.length; y++) {
        for (let x = 0; x < grid[y].length; x++) {
          const c = grid[y][x];
          if (c === ".") continue;
          ctx.fillStyle = c === "B" ? color : c === "S" ? shade : PIXEL_COLORS[c];
          ctx.fillRect(x * scale, y * scale, scale, scale);
        }
      }
      url = canvas.toDataURL();
    } catch (err) {}
    pixelArtCache.set(key, url);
    return url;
  }

  const CAR_PHOTO_BASES = ["img/cars/", "https://cdn.jsdelivr.net/gh/wwgv9vc64b-cell/touge-legends@fe18812ce6e03d99ca414949d031dcde4d86a5f3/img/cars/"];
  const RIVAL_PHOTO = { todo: "ek9-todo", smiley: "ek9-todo", shinji: "shinji-levin" };
  const RIVAL_TOP = { shinji: "shinji-levin" };
  const carPhotoState = new Map();

  function setCarPortrait(img, model, color) {
    img.onload = null;
    img.onerror = null;
    const state = carPhotoState.get(model);
    if (state !== undefined) {
      if (state === "fail") { img.classList.remove("car-photo"); img.src = carArtPixel(model, color); }
      else { img.classList.add("car-photo"); img.src = state; }
      return;
    }
    const sources = CAR_PHOTO_BASES.map(base => base + model + ".png");
    let idx = 0;
    img.classList.remove("car-photo");
    img.onload = () => {
      if (!img.src.endsWith(model + ".png")) return;
      carPhotoState.set(model, img.src);
      img.classList.add("car-photo");
    };
    img.onerror = () => {
      if (!img.src.endsWith(model + ".png")) return;
      idx++;
      if (idx < sources.length) { img.src = sources[idx]; return; }
      img.onload = null;
      carPhotoState.set(model, "fail");
      img.classList.remove("car-photo");
      img.src = carArtPixel(model, color);
    };
    img.src = sources[0];
  }

  // ---------------------------------------------------------
  // SAFE SCREEN INSERTION (works with or without #game)
  // ---------------------------------------------------------

  function insertRaceSection(section) {
    const raceScreen = $("race-screen");
    const root =
      $("game") ||
      (raceScreen ? raceScreen.parentNode : null) ||
      document.querySelector(".game-container")?.parentNode ||
      document.body;

    if (raceScreen && raceScreen.parentNode === root) {
      root.insertBefore(section, raceScreen);
    } else {
      root.appendChild(section);
    }
  }

  function claimScreen(id) {
    let el = $(id);
    if (!el) {
      el = document.createElement("section");
      el.id = id;
      el.className = "screen";
      el.classList.add("hidden");
      insertRaceSection(el);
    } else if (el.dataset.tougeBuilt !== "1") {
      while (el.firstChild) el.removeChild(el.firstChild);
    }
    el.dataset.tougeBuilt = "1";
    if (!el.classList.contains("screen")) el.classList.add("screen");
    return el;
  }

  function flashSaved() {
    const el = $("settings-saved");
    if (!el) return;
    el.style.opacity = "1";
    if (typeof clearTimeout === "function") clearTimeout(flashSaved._t);
    flashSaved._t = setTimeout(() => {
      el.style.opacity = "0";
    }, 1200);
  }

  // ---------------------------------------------------------
  // MENU STYLES
  // ---------------------------------------------------------

  function ensureMenuStyles() {
    if ($("touge-menu-art-styles")) return;
    const style = document.createElement("style");
    style.id = "touge-menu-art-styles";
    style.textContent = `
      .car-option { display:flex !important; align-items:center !important; gap:13px !important; min-height:92px; padding:9px 12px !important; cursor:pointer; overflow:hidden; }
      .car-option .garage-car-art { display:block; width:96px; height:36px; flex:0 0 96px; object-fit:contain; image-rendering:pixelated; filter:drop-shadow(0 5px 6px rgba(0,0,0,.6)); }
      .car-option .garage-car-info { display:flex; flex:1; min-width:0; flex-direction:column; gap:7px; text-align:left; }
      .car-option .garage-car-info strong { display:block; font-size:13px; }
      .car-option .garage-car-info span { display:block; font-size:11px; opacity:.85; }
      .car-option.selected { border-color:#ff8500 !important; }
      .car-option.browsing { border-color:#4a90d9 !important; background:#1b2534 !important; }
      .car-buy-btn { margin-top:8px; padding:10px 26px; border:1px solid #ffb13b; background:var(--orange); color:#1a1206; font:12px Orbitron; font-weight:800; letter-spacing:2px; cursor:pointer; transition:transform .08s ease, filter .12s ease; box-shadow:0 4px 14px rgba(255,133,0,.35); }
      .car-buy-btn:hover { filter:brightness(1.12); }
      .car-buy-btn:active { transform:scale(.94); filter:brightness(.9); }
      .car-buy-btn.buy-flash { animation:buyflash .5s ease; }
      @keyframes buyflash { 0% { filter:brightness(2.4); } 100% { filter:brightness(1); } }
      .car-req-box { margin:12px 0 4px; padding:10px 12px; background:rgba(8,12,19,.55); border:1px solid rgba(140,160,190,.25); border-radius:4px; font-size:11px; line-height:1.8; text-align:left; color:#c4cedb; }
      .car-req-box strong { color:#ffd000; }
      .modal-overlay { position:fixed; inset:0; background:rgba(5,8,12,.8); display:flex; align-items:center; justify-content:center; z-index:9999; animation:modalin .16s ease; }
      @keyframes modalin { from { opacity:0; } to { opacity:1; } }
      .buy-modal { width:min(92vw,430px); background:linear-gradient(160deg,#1a2433,#10151e); border:1px solid #3a4658; border-top:3px solid var(--orange); border-radius:6px; padding:20px; box-shadow:0 18px 50px rgba(0,0,0,.6); }
      .buy-modal h3 { font:15px Orbitron; color:var(--orange); letter-spacing:1px; margin:0 0 14px; }
      .buy-modal-rows { display:grid; gap:8px; margin-bottom:12px; }
      .buy-modal-rows > div { display:flex; justify-content:space-between; background:#141c28; border:1px solid #2c3646; border-radius:4px; padding:9px 12px; font-size:11px; }
      .buy-modal-rows strong { font-variant-numeric:tabular-nums; color:#eef3f9; }
      .buy-modal-rows strong.bad { color:#ff7a6b; }
      .buy-modal-rows strong.good { color:#7ee08a; }
      .buy-modal-note { font-size:11px; color:#9ca8b9; margin:10px 0 16px; line-height:1.6; }
      .buy-modal-actions { display:flex; gap:10px; }
      .buy-modal-actions button { flex:1; padding:11px 8px; font:11px Orbitron; font-weight:800; letter-spacing:1px; cursor:pointer; transition:transform .08s ease, filter .12s ease; }
      .buy-modal-actions button:active { transform:scale(.96); }
      #buy-confirm-yes { background:var(--orange); border:1px solid #ffb13b; color:#1a1206; }
      #buy-confirm-yes:hover { filter:brightness(1.12); }
      #buy-confirm-no { background:#2c3a4d; border:1px solid #4b5b70; color:#dfe6ee; }
      #buy-confirm-no:hover { border-color:var(--orange); }
      .car-option .lock-tag { color:#ff9b6b; font-size:10px; }
      .garage-preview-art { display:block; position:static; transform:none; width:auto; max-width:100%; max-height:178px; object-fit:contain; filter:drop-shadow(0 10px 12px rgba(0,0,0,.6)); z-index:2; }
      .car-preview { height:auto !important; min-height:0; padding:14px 14px 12px; gap:10px; box-sizing:border-box; }
      .garage-photo-stage { display:flex; justify-content:center; align-items:center; width:100%; min-height:186px; padding:10px; background:linear-gradient(180deg,rgba(8,12,19,.72),rgba(8,12,19,.45)); border:1px solid rgba(140,160,190,.28); border-radius:4px; box-sizing:border-box; box-shadow:inset 0 1px 0 rgba(255,255,255,.05), 0 6px 14px rgba(0,0,0,.35); }
      .rival-card { overflow:hidden; }
      .rival-header-art { display:flex; align-items:center; gap:13px; margin-bottom:10px; }
      .rival-car-art { width:100px; height:42px; object-fit:contain; flex:0 0 100px; image-rendering:pixelated; filter:drop-shadow(0 5px 6px rgba(0,0,0,.55)); }
      .car-option .garage-car-art.car-photo, .garage-preview-art.car-photo, .rival-car-art.car-photo { image-rendering:auto; }
      .rival-info { flex:1; min-width:0; }
      .rival-chart { display:grid; gap:7px; margin:12px 0; text-align:left; }
      .rival-chart-row { display:grid; grid-template-columns:92px 1fr 42px; align-items:center; gap:7px; font-size:10px; }
      .rival-chart-track { height:7px; background:rgba(0,0,0,.35); border-radius:8px; overflow:hidden; }
      .rival-chart-fill { height:100%; background:linear-gradient(90deg,#ffb13b,#ff7200); border-radius:8px; }
      .rival-chart-value { text-align:right; font-variant-numeric:tabular-nums; }
      .rival-power { color:var(--yellow); font:11px Orbitron; margin:4px 0; }
      .rival-description { font-size:12px; opacity:.8; margin:8px 0; }
      .seasonal-tag { color:#7ee08a; font:10px Orbitron; letter-spacing:1px; }
      .course-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
      .course-actions button { margin-top:15px; background:var(--orange); border:0; padding:10px 4px; font:10px Orbitron; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .course-actions .mode-btn { background:#2c3a4d; color:#dfe6ee; border:1px solid #4b5b70; }
      .mode-btn:hover { border-color:var(--orange); }
      .rep-note { color:#ffb13b; font-size:11px; margin:6px 0; }
      .profile-stats { display:flex; gap:8px; justify-content:flex-end; margin-top:3px; }
      .profile-stat { display:flex; flex-direction:column; gap:1px; border:1px solid #344054; background:#121a26; padding:3px 9px 4px; text-align:right; min-width:96px; }
      .profile-stat div { color:#8a97a8; font:8px Orbitron; letter-spacing:2px; }
      .profile-stat #cash { font-size:14px; }
      .profile-stat strong { font:12px Orbitron; }
      .secret-card { grid-column:1 / -1; border-color:#7a5cff !important; background:linear-gradient(145deg,#1a1b33,#101322); }
      .secret-card h3 { color:#c9b8ff; }
      .legend-card { grid-column:1 / -1; border-color:#ffd000 !important; background:linear-gradient(145deg,#33290f,#101322); }
      .season-banner { background:#151d29; border:1px solid #344054; border-left:3px solid #7ee08a; padding:12px 16px; margin-bottom:20px; font:12px Orbitron; letter-spacing:1px; }
      .season-banner small { display:block; color:#9ca8b9; font:11px Rajdhani; margin-top:5px; letter-spacing:0; }
      .dealer-banner { background:linear-gradient(100deg,#3a2410,#151d29); border:1px solid #ffb13b; padding:12px 16px; margin-bottom:16px; font:12px Orbitron; }
      .dealer-banner em { color:var(--yellow); font-style:normal; }
      .paint-row { display:flex; gap:8px; flex-wrap:wrap; margin:10px 0; }
      .paint-swatch { width:34px; height:34px; border:2px solid #344054; border-radius:4px; cursor:pointer; }
      .paint-swatch.active { border-color:var(--orange); }
      .trophy-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:12px; }
      .trophy-card { background:#151d29; border:1px solid #344054; padding:14px; }
      .trophy-card.earned { border-color:var(--yellow); }
      .trophy-card h4 { font:12px Orbitron; margin-bottom:6px; }
      .trophy-card p { color:#9ca8b9; font-size:12px; }
      .trophy-card .trophy-status { margin-top:8px; font:11px Orbitron; color:var(--yellow); }
      .trophy-card .trophy-status.locked { color:#8792a1; }
      .medal-row { display:flex; justify-content:space-between; font-size:12px; margin:3px 0; }
      .stats-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(200px,1fr)); gap:12px; max-width:760px; }
      .stat-card { background:#151d29; border:1px solid #344054; border-left:3px solid var(--orange); padding:14px; }
      .stat-card small { display:block; color:var(--muted); font:9px Orbitron; letter-spacing:1px; }
      .stat-card strong { display:block; font:17px Orbitron; margin-top:8px; }
      .compare-row { background:#151d29; border:1px solid #2c3a4a; padding:8px 10px; margin-bottom:8px; }
      .compare-row .compare-name { font:11px Orbitron; margin-bottom:6px; display:flex; justify-content:space-between; }
      .compare-row .compare-name em { color:var(--yellow); font-style:normal; font-size:9px; }
      .compare-bars { display:grid; gap:4px; }
      .compare-bar { display:grid; grid-template-columns:52px 1fr 1fr; gap:6px; align-items:center; font-size:9px; color:#9ca8b9; }
      .compare-bar .bar { height:6px; background:#0d1420; overflow:hidden; border-radius:3px; }
      .compare-bar .bar div { height:100%; }
      .compare-bar .bar.you div { background:linear-gradient(90deg,#ff6500,#ffd000); }
      .compare-bar .bar.them div { background:#5b7ba6; }
      .result-records { margin:18px auto 6px; max-width:420px; display:grid; gap:7px; }
      .result-records div { display:flex; justify-content:space-between; background:#151d29; border:1px solid #344054; padding:9px 14px; font-size:13px; }
      .result-records .new-record { color:var(--yellow); font-weight:800; }
      .result-badges { margin:12px auto 0; max-width:420px; display:grid; gap:6px; }
      .result-badges div { background:#1a2415; border:1px solid #7ee08a; padding:8px 14px; font:11px Orbitron; color:#c9f0cf; text-align:center; }
      .result-rep-line { margin:10px auto 0; max-width:420px; text-align:center; font:14px Orbitron; }
      .result-rep-line .rep-gain { color:var(--yellow); }
      .result-rep-line .rep-loss { color:#ff6a5e; }
      .settings-grid { max-width:640px; display:grid; gap:14px; }
      .setting-row { display:grid; grid-template-columns:200px 1fr; align-items:center; gap:16px; background:#151d29; border:1px solid #344054; padding:14px 16px; }
      .setting-row label { font:11px Orbitron; letter-spacing:1px; color:#c6d0dc; }
      .setting-row select, .setting-row input[type="range"] { width:100%; }
      .setting-row select { background:#0d1420; color:white; border:1px solid #455168; padding:8px; font:12px Rajdhani; }
      .setting-row .range-value { color:var(--yellow); font:11px Orbitron; margin-left:10px; }
      .rival-dialogue { position:absolute; top:15%; left:50%; transform:translateX(-50%); max-width:56%; text-align:center; color:#fff3d6; font-family:Rajdhani,sans-serif; font-style:italic; font-weight:700; font-size:12px; text-shadow:0 2px 5px #000; pointer-events:none; z-index:30; }
      .twop-cars { display:grid; gap:12px; max-width:560px; }
      .setup-row { display:grid; grid-template-columns:170px 1fr; align-items:center; gap:14px; background:#151d29; border:1px solid #344054; padding:12px 14px; }
      .setup-row label { font:11px Orbitron; letter-spacing:1px; color:#c6d0dc; }
      .setup-row select { background:#0d1420; color:white; border:1px solid #455168; padding:8px; font:12px Rajdhani; }
      .twop-controls-note { margin-top:14px; color:#9ca8b9; font-size:14px; }
      #twop-start { margin-top:20px; max-width:340px; }
      .tier-select { background:#0d1420; color:white; border:1px solid #455168; padding:4px 6px; font:11px Orbitron; margin-right:8px; }
    `;
    document.head.appendChild(style);
  }

  // ---------------------------------------------------------
  // SCREEN MANAGEMENT
  // ---------------------------------------------------------

  const screenIds = ["main-menu", "career-screen", "garage-screen", "rival-screen", "twoplayer-screen", "trophy-screen", "stats-screen", "race-screen", "result-screen", "settings-screen"];

  function showScreen(id) {
    screenIds.forEach(screenId => {
      const el = $(screenId);
      if (el) el.classList.toggle("hidden", screenId !== id);
    });
    currentScreen = id;
    if (id === "main-menu") {
      const heroCar = $("hero-car-name");
      if (heroCar) heroCar.textContent = currentCar().shortName;
    }
    if (id === "race-screen" && typeof applyDisplayScale === "function") {
      requestAnimationFrame(applyDisplayScale);
    }
    if (typeof updateRadio === "function") updateRadio();
  }

  function showMenu() {
    race.active = false;
    race.paused = false;
    race.resumeCountdown = null;
    saveGame();
    showScreen("main-menu");
    updateMoney();
  }

  function backToMenu() {
    if (race.mode === "endless" && race.active && !race.finished) {
      finishEndless();
      return;
    }
    if (data.testDriveReturn) endTestDrive();
    if (race.animationFrame) {
      cancelAnimationFrame(race.animationFrame);
      race.animationFrame = null;
    }
    race.active = false;
    race.paused = false;
    race.resumeCountdown = null;
    showMenu();
  }

  // ---------------------------------------------------------
  // SETTINGS SCREEN
  // ---------------------------------------------------------

  function ensureSettingsScreen() {
    const section = claimScreen("settings-screen");
    section.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">TUNE YOUR EXPERIENCE</span><h2>SETTINGS</h2></div>
        <button class="back-btn">← BACK</button>
      </div>
      <div class="settings-grid">
        <div class="setting-row"><label>SPEED UNITS</label>
          <select id="setting-units"><option value="kmh">KM/H</option><option value="mph">MPH</option></select></div>
        <div class="setting-row"><label>MAP ZOOM</label>
          <select id="setting-minimap"><option value="small">Far (see more road)</option><option value="medium">Normal</option><option value="large">Close (zoomed in)</option></select></div>
        <div class="setting-row"><label>CAMERA SHAKE</label>
          <div><input id="setting-shake" type="range" min="0" max="150" step="5" value="100"><span class="range-value" id="setting-shake-value">100%</span></div></div>
        <div class="setting-row"><label>GRAPHICS QUALITY</label>
          <select id="setting-graphics"><option value="low">Low (performance mode)</option><option value="high">High (lighting, particles, effects)</option><option value="ultra">ULTRA (max particles + effects)</option></select></div>
        <div class="setting-row"><label>DISPLAY SIZE</label>
          <select id="setting-display"><option value="fit">Fit screen (recommended)</option><option value="p100">100% (960 × 600)</option><option value="p90">90%</option><option value="p75">75%</option><option value="p60">60% (small laptops)</option></select></div>
        <div class="setting-row"><label>SCREEN FILL</label>
          <select id="setting-screenfill"><option value="native">NATIVE FULLSCREEN (recommended)</option><option value="stretch">STRETCH TO WINDOW (console style, works anywhere)</option></select></div>
        <div class="setting-row"><label>DIFFICULTY</label>
          <select id="setting-difficulty"><option value="easy">EASY — rivals are slower</option><option value="normal">NORMAL — as designed</option><option value="hard">HARD — rivals push harder</option></select></div>
        <div class="setting-row"><label>TRANSMISSION</label>
          <select id="setting-transmission"><option value="auto">AUTOMATIC</option><option value="manual">MANUAL — E shifts up, Q shifts down</option></select></div>
        <div class="setting-row"><label>TRAFFIC (ENDLESS / PRACTICE)</label>
          <select id="setting-traffic"><option value="on">ON — dodge traffic, earn bonus money in Endless</option><option value="off">OFF — empty mountain</option></select></div>
        <div class="setting-row"><label>ENGINE + TIRE SOUND</label>
          <select id="setting-sound"><option value="on">ON</option><option value="off">OFF</option></select></div>
        <div class="setting-row"><label>RACE MUSIC</label>
          <select id="setting-music"><option value="on">ON — built-in radio plays during races</option><option value="off">OFF — engine sound only</option></select></div>
        <div class="setting-row"><label>RACE PLAYLIST — TOGGLE / REMOVE SONGS (SAVED)</label>
          <div id="playlist-manager" style="width:100%;max-width:420px;max-height:200px;overflow-y:auto;border:1px solid #455168;background:#10161f;padding:8px;display:flex;flex-direction:column;gap:6px;"></div></div>
        <div class="setting-row"><label>ADD SONG (DIRECT .MP3 / .OGG LINK)</label>
          <div><input id="setting-radio-url" type="text" placeholder="https://example.com/song.mp3" style="width:230px;padding:8px;background:#10161f;border:1px solid #455168;color:#fff;font:11px Rajdhani;">
          <button type="button" id="radio-url-save" style="padding:8px 12px;border:1px solid #455168;background:#1c2534;color:#ffd000;font:10px Orbitron;cursor:pointer;margin-left:8px;">ADD</button></div></div>
      </div>
      <h3 class="subheading">SAVE DATA</h3>
      <div class="setting-row"><label>MOVE / BACKUP SAVE</label>
        <div><button type="button" id="save-export" style="background:#1c2534;color:#fff;border:1px solid #455168;padding:9px 14px;font:10px Orbitron;cursor:pointer;">EXPORT CODE</button>
        <button type="button" id="save-import" style="background:#1c2534;color:#fff;border:1px solid #455168;padding:9px 14px;font:10px Orbitron;cursor:pointer;margin-left:8px;">IMPORT CODE</button></div></div>
      <div class="setting-row"><label>CLOUD SYNC — PLAY FROM ANY PC</label>
        <div><button type="button" id="save-cloud-up" style="background:#1c2534;color:#7ee08a;border:1px solid #455168;padding:9px 14px;font:10px Orbitron;cursor:pointer;">UPLOAD TO CLOUD</button>
        <button type="button" id="save-cloud-down" style="background:#1c2534;color:#7ee08a;border:1px solid #455168;padding:9px 14px;font:10px Orbitron;cursor:pointer;margin-left:8px;">DOWNLOAD FROM CLOUD</button></div></div>
      <h3 class="subheading">VERSION</h3>
      <div class="setting-row"><label>WHAT'S NEW — V${GAME_VERSION}</label>
        <div id="changelog-box" style="width:100%;max-width:560px;max-height:240px;overflow-y:auto;border:1px solid #455168;background:#10161f;padding:10px;display:flex;flex-direction:column;gap:10px;"></div></div>
      <div id="settings-saved" style="position:fixed;bottom:26px;right:30px;color:#7ee08a;font:12px Orbitron;letter-spacing:2px;opacity:0;transition:opacity .25s;pointer-events:none;">SAVED ✓</div>`;
  }

  function renderChangelog() {
    const box = $("changelog-box");
    if (!box) return;
    box.innerHTML = RELEASES.map(r => `
      <div>
        <div style="color:#ffd000;font:11px Orbitron;letter-spacing:1px;">v${r.version} — ${r.name} <span style="color:#5a6572;">(${r.date})</span></div>
        ${r.items.map(item => `<div style="color:#aab4c0;font:11px Rajdhani;">• ${item}</div>`).join("")}
      </div>`).join("");
  }

  function renderPlaylistManager() {
    const box = $("playlist-manager");
    if (!box) return;
    const playlist = Array.isArray(data.settings.playlist) ? data.settings.playlist : [];
    const customs = Array.isArray(data.settings.customSongs) ? data.settings.customSongs : [];
    const rows = [];
    const btnStyle = "padding:5px 10px;border:1px solid #455168;background:#1c2534;color:#ffd000;font:9px Orbitron;cursor:pointer;margin-left:auto;white-space:nowrap;";
    BGM_LIBRARY.forEach(track => {
      const on = playlist.includes(track.file);
      rows.push(`<div style="display:flex;align-items:center;gap:8px;"><span style="color:${on ? "#7ee08a" : "#8a94a2"};font:11px Rajdhani;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${on ? "♪ " : "　"}${track.label}</span><button type="button" class="pl-btn" data-action="${on ? "remove" : "add"}" data-file="${track.file}" style="${btnStyle}">${on ? "REMOVE" : "ADD"}</button></div>`);
    });
    customs.forEach((song, index) => {
      rows.push(`<div style="display:flex;align-items:center;gap:8px;"><span style="color:#7ee08a;font:11px Rajdhani;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">♪ ${song.name || "Custom song"} <span style="color:#5a6572;">(yours)</span></span><button type="button" class="pl-btn" data-action="remove-custom" data-index="${index}" style="${btnStyle}">REMOVE</button></div>`);
    });
    if (!rows.length) {
      rows.push('<div style="color:#8a94a2;font:11px Rajdhani;">Playlist empty — add a song below or re-add a built-in one.</div>');
    }
    box.innerHTML = rows.join("");
  }

  function openSettings() {
    ensureSettingsScreen();
    $("setting-units").value = data.settings.units;
    $("setting-minimap").value = data.settings.minimap;
    $("setting-graphics").value = data.settings.graphics;
    $("setting-display").value = data.settings.displaySize || "fit";
    $("setting-screenfill").value = data.settings.screenFill || "native";
    $("setting-difficulty").value = data.settings.difficulty || "normal";
    $("setting-transmission").value = data.settings.transmission || "auto";
    $("setting-traffic").value = data.settings.traffic ? "on" : "off";
    $("setting-sound").value = data.settings.sound ? "on" : "off";
    $("setting-music").value = data.settings.music ? "on" : "off";
    renderPlaylistManager();
    renderChangelog();
    const shakeSlider = $("setting-shake");
    shakeSlider.value = Math.round(data.settings.shake * 100);
    $("setting-shake-value").textContent = shakeSlider.value + "%";
    showScreen("settings-screen");
  }

  function applyDisplayScale() {
    if (!canvas) return;
    const mode = data.settings.displaySize || "fit";
    const presets = { p100: 1, p90: 0.9, p75: 0.75, p60: 0.6 };
    let scale = presets[mode];
    if (scale == null) {
      const frame = $("game");
      const stretch = isStretchMode();
      const expanded = isFullscreen() || stretch;
      const chromeH = stretch ? 64 : expanded ? 120 : 185;
      const viewW = Math.max(320, (window.innerWidth || 1280) - 44);
      const viewH = Math.max(240, (window.innerHeight || 720) - chromeH);
      const frameW = frame && frame.clientWidth ? Math.max(320, frame.clientWidth - 60) : viewW;
      scale = clamp(Math.min(viewW / W, viewH / H, frameW / W), 0.4, expanded ? 2.4 : 1.14);
    }
    const w = Math.round(W * scale);
    const h = Math.round(H * scale);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    const container = canvas.closest(".game-container") || canvas.parentElement;
    if (container && container !== document.body) {
      container.style.width = w + "px";
      container.style.height = h + "px";
    }
  }

  function applySpeedUnitLabels() {
    const unit = speedUnitLabel();
    document.querySelectorAll("#hud-speed-unit,#hud-speed-unit-p1,#hud-speed-unit-p2").forEach(el => {
      el.textContent = unit;
    });
  }

  // ---------------------------------------------------------
  // TWO PLAYER SETUP
  // ---------------------------------------------------------

  let twopSel = { p1: null, p2: null };

  function twopSetting(key) {
    return (data.settings.twoPlayer || defaultTwoPlayerSettings())[key];
  }

  function saveTwopSetting(key, value) {
    if (!data.settings.twoPlayer) data.settings.twoPlayer = defaultTwoPlayerSettings();
    data.settings.twoPlayer[key] = value;
    saveGame();
  }

  function twopCarStat(label, value, max, hue) {
    const pct = Math.round(clamp(value / max, 0, 1) * 100);
    return `<div class="twop-stat"><span>${label}</span><div class="twop-stat-track"><div class="twop-stat-fill" style="width:${pct}%;background:${hue}"></div></div><b class="twop-stat-val">${value}</b></div>`;
  }

  function twopCarCardHTML(player) {
    const carId = twopSel[player] || (player === "p1" ? data.selectedCar : "s13");
    const car = CARS[carId] || CARS.ae86;
    const accent = player === "p1" ? "#7fd4ff" : "#8ef0a8";
    return `
      <div class="twop-car-card" style="--accent:${accent}">
        <div class="twop-car-head" style="color:${accent}">${player === "p1" ? "PLAYER 1 · W A S D" : "PLAYER 2 · ↑ ← ↓ →"}</div>
        <div class="twop-car-preview"><img id="twop-preview-${player}" alt="${car.shortName}"></div>
        <div class="twop-car-name">${car.shortName}</div>
        <div class="twop-car-stats">
          ${twopCarStat("SPEED", car.speed, 215, accent)}
          ${twopCarStat("ACCEL", car.acceleration, 112, accent)}
          ${twopCarStat("HANDLING", car.handling, 99, accent)}
          ${twopCarStat("DRIFT", car.drift, 99, accent)}
        </div>
        <div class="twop-car-arrows">
          <button class="twop-arrow" data-player="${player}" data-dir="-1">◀</button>
          <button class="twop-arrow" data-player="${player}" data-dir="1">▶</button>
        </div>
      </div>`;
  }

  function ensureTwoPlayerScreen() {
    if (!twopSel.p1) twopSel.p1 = (data.twopCars && CARS[data.twopCars.p1]) ? data.twopCars.p1 : data.selectedCar;
    if (!twopSel.p2) twopSel.p2 = (data.twopCars && CARS[data.twopCars.p2]) ? data.twopCars.p2 : "s13";
    const tp = data.settings.twoPlayer || defaultTwoPlayerSettings();
    const section = claimScreen("twoplayer-screen");
    section.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">SAME KEYBOARD. NO MERCY.</span><h2>2 PLAYER BATTLE</h2></div>
        <button class="back-btn">← BACK</button>
      </div>
      <h3 class="subheading">SELECT COURSE — ALL UNLOCKED IN VERSUS</h3>
      <div id="twop-course-list" class="course-grid"></div>
      <h3 class="subheading">CHOOSE YOUR MACHINES</h3>
      <div class="twop-cars">
        ${twopCarCardHTML("p1")}
        <div class="twop-vs-divider"><span class="twop-vs-badge"><i>VS</i></span></div>
        ${twopCarCardHTML("p2")}
      </div>
      <div class="twop-options">
        <div class="twop-option-row">
          <span class="twop-option-label">RACE TYPE</span>
          <div class="twop-toggle-group" id="twop-race-type">
            <button class="twop-toggle ${tp.chase ? "" : "active"}" data-value="standard">STANDARD</button>
            <button class="twop-toggle ${tp.chase ? "active" : ""}" data-value="chase">CHASE</button>
          </div>
        </div>
        <div class="twop-option-row ${tp.chase ? "" : "twop-hidden"}" id="twop-chase-options">
          <span class="twop-option-label">HEAD START</span>
          <div class="twop-toggle-group" id="twop-chase-head">
            ${[250, 400, 600].map(h => `<button class="twop-toggle ${tp.chaseHead === h ? "active" : ""}" data-value="${h}">${h} M</button>`).join("")}
          </div>
          <span class="twop-option-label">CHASER</span>
          <div class="twop-toggle-group" id="twop-chase-role">
            <button class="twop-toggle ${tp.chaseChaser === 1 ? "active" : ""}" data-value="1">P1 CHASES</button>
            <button class="twop-toggle ${tp.chaseChaser === 2 ? "active" : ""}" data-value="2">P2 CHASES</button>
          </div>
        </div>
        <div class="twop-option-row">
          <span class="twop-option-label">CONTACT</span>
          <div class="twop-toggle-group" id="twop-collisions">
            <button class="twop-toggle ${tp.collisions === "bump" ? "active" : ""}" data-value="bump">BUMP</button>
            <button class="twop-toggle ${tp.collisions === "clean" ? "active" : ""}" data-value="clean">CLEAN</button>
            <button class="twop-toggle ${tp.collisions === "none" ? "active" : ""}" data-value="none">NONE</button>
          </div>
        </div>
        <div class="twop-option-row">
          <span class="twop-option-label">WINNER'S GHOST REMATCH</span>
          <div class="twop-toggle-group" id="twop-ghosts">
            <button class="twop-toggle ${tp.ghosts ? "active" : ""}" data-value="on">ON</button>
            <button class="twop-toggle ${tp.ghosts ? "" : "active"}" data-value="off">OFF</button>
          </div>
        </div>
      </div>
      <button id="twop-start" class="main-button">START RACE <span>▶</span></button>
      <p class="twop-controls-note">
        P1: W accelerate · A/D steer · S brake · SPACE handbrake drift &nbsp;|&nbsp;
        P2: ↑ accelerate · ←/→ steer · ↓ brake · RIGHT SHIFT handbrake drift &nbsp;|&nbsp;
        ESC pause · R restart. Slipstream behind the other car to gain speed.
      </p>`;
    insertRaceSection(section);
    renderTwoPlayerCourses();
    ["p1", "p2"].forEach(p => {
      const img = $("twop-preview-" + p);
      if (img) setCarPortrait(img, (CARS[twopSel[p]] || CARS.ae86).model, getCarColor(CARS[twopSel[p]] || CARS.ae86));
    });
    section.querySelectorAll(".twop-arrow").forEach(btn => {
      btn.addEventListener("click", event => {
        event.stopPropagation();
        const player = btn.getAttribute("data-player");
        const ids = Object.keys(CARS);
        const cur = Math.max(0, ids.indexOf(twopSel[player]));
        const dir = Number(btn.getAttribute("data-dir"));
        twopSel[player] = ids[(cur + dir + ids.length) % ids.length];
        data.twopCars = { ...data.twopCars, [player]: twopSel[player] };
        saveGame();
        const car = CARS[twopSel[player]];
        const img = $("twop-preview-" + player);
        if (img) setCarPortrait(img, car.model, getCarColor(car));
        const card = btn.closest(".twop-car-card");
        if (card) {
          card.querySelector(".twop-car-name").textContent = car.shortName;
          card.querySelectorAll(".twop-stat").forEach((row, i) => {
            const val = [car.speed, car.acceleration, car.handling, car.drift][i];
            const max = [215, 112, 99, 99][i];
            row.querySelector(".twop-stat-fill").style.width = Math.round(clamp(val / max, 0, 1) * 100) + "%";
            const valEl = row.querySelector(".twop-stat-val");
            if (valEl) valEl.textContent = val;
          });
        }
      });
    });
    section.querySelectorAll(".twop-toggle-group").forEach(group => {
      group.addEventListener("click", event => {
        const btn = event.target.closest(".twop-toggle");
        if (!btn) return;
        group.querySelectorAll(".twop-toggle").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const id = group.id;
        const value = btn.getAttribute("data-value");
        if (id === "twop-race-type") {
          saveTwopSetting("chase", value === "chase");
          $("twop-chase-options")?.classList.toggle("twop-hidden", value !== "chase");
        } else if (id === "twop-chase-head") {
          saveTwopSetting("chaseHead", Number(value));
        } else if (id === "twop-chase-role") {
          saveTwopSetting("chaseChaser", Number(value));
        } else if (id === "twop-collisions") {
          saveTwopSetting("collisions", value);
        } else if (id === "twop-ghosts") {
          saveTwopSetting("ghosts", value === "on");
        }
      });
    });
  }

  function renderTwoPlayerCourses() {
    const list = $("twop-course-list");
    if (!list) return;
    list.innerHTML = "";
    const courses = regularCourses().concat(Object.values(COURSES).filter(course => course.finalStage));
    courses.forEach(course => {
      const selected = data.selectedCourse === course.id;
      const card = document.createElement("div");
      card.className = "course-card";
      card.style.cursor = "pointer";
      if (selected) card.style.borderColor = "var(--orange)";
      card.innerHTML = `
        <h3>${course.name}</h3>
        <p>${course.location}</p>
        <p>${course.description}</p>
        <p style="color:#ffd000;font-size:12px">${selected ? "SELECTED" : "TAP TO SELECT"}</p>`;
      card.addEventListener("click", () => {
        data.selectedCourse = course.id;
        saveGame();
        renderTwoPlayerCourses();
      });
      list.appendChild(card);
    });
  }

  function openTwoPlayerSetup() {
    ensureTwoPlayerScreen();
    renderTwoPlayerCourses();
    showScreen("twoplayer-screen");
  }

  // ---------------------------------------------------------
  // TROPHY SCREEN (medals + badges)
  // ---------------------------------------------------------

  function ensureTrophyScreen() {
    const section = claimScreen("trophy-screen");
    section.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">PROVE IT ON THE MOUNTAIN</span><h2>TROPHIES</h2></div>
        <button class="back-btn">← BACK</button>
      </div>
      <h3 class="subheading">COURSE MEDALS</h3>
      <div id="medal-grid" class="trophy-grid"></div>
      <h3 class="subheading">ACHIEVEMENT BADGES</h3>
      <div id="badge-grid" class="trophy-grid"></div>`;
  }

  function openTrophies() {
    ensureTrophyScreen();
    const medalGrid = $("medal-grid");
    medalGrid.innerHTML = "";
    regularCourses().forEach(course => {
      const m = data.medals[course.id] || {};
      const card = document.createElement("div");
      card.className = "trophy-card";
      const row = (label, val) => `<div class="medal-row"><span>${label}</span><span>${MEDAL_ICONS[val]} ${MEDAL_NAMES[val]}</span></div>`;
      card.innerHTML = `
        <h4>${course.name}</h4>
        ${row("TIME", m.time || 0)}
        ${row("DRIFT", m.drift || 0)}
        ${row("CLEAN RUN", m.clean ? 3 : 0)}`;
      medalGrid.appendChild(card);
    });
    const badgeGrid = $("badge-grid");
    badgeGrid.innerHTML = "";
    BADGES.forEach(badge => {
      const earned = !!data.badges[badge.id];
      if (badge.secret && !earned) {
        const locked = document.createElement("div");
        locked.className = "trophy-card";
        locked.innerHTML = '<h4>\u2726 ???</h4><p>Secret badge \u2014 keep driving to discover it.</p><div class="trophy-status locked">SECRET</div>';
        badgeGrid.appendChild(locked);
        return;
      }
      const card = document.createElement("div");
      card.className = "trophy-card" + (earned ? " earned" : "");
      card.innerHTML = `
        <h4>${earned ? "✦ " : ""}${badge.name}</h4>
        <p>${badge.desc}</p>
        <div class="trophy-status ${earned ? "" : "locked"}">${earned ? "EARNED · +" + moneyText(badge.reward) : "REWARD " + moneyText(badge.reward)}</div>`;
      badgeGrid.appendChild(card);
    });
    showScreen("trophy-screen");
  }

  // ---------------------------------------------------------
  // STATS SCREEN
  // ---------------------------------------------------------

  function ensureStatsScreen() {
    const section = claimScreen("stats-screen");
    section.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">THE DRIVER'S RECORD</span><h2>STATS</h2></div>
        <button class="back-btn">← BACK</button>
      </div>
      <div id="stats-grid" class="stats-grid"></div>`;
  }

  function openStats() {
    ensureStatsScreen();
    const grid = $("stats-grid");
    grid.innerHTML = "";
    const carRaces = data.stats.carRaces || {};
    const favorite = Object.entries(carRaces).sort((a, b) => b[1] - a[1])[0];
    const rows = [
      ["RACES RUN", data.stats.races],
      ["WINS", data.totalWins],
      ["DISTANCE DRIVEN", (data.stats.km / 1000).toFixed(1) + " KM"],
      ["TOTAL DRIFT POINTS", Math.floor(data.totalDriftPoints).toLocaleString()],
      ["MONEY EARNED", moneyText(data.stats.earned || 0)],
      ["RIVALS BEATEN", data.defeatedRivals.length + " / " + Object.keys(RIVALS).length],
      ["MEDALS EARNED", medalCount()],
      ["BADGES EARNED", Object.keys(data.badges).length + " / " + BADGES.length],
      ["FAVORITE CAR", favorite ? (CARS[favorite[0]]?.shortName || favorite[0]) + " · " + favorite[1] + " RUNS" : "—"],
      ["ENDLESS RECORD", data.endlessBest.dist ? Math.floor(data.endlessBest.dist) + " M" : "—"]
    ];
    rows.forEach(([label, value]) => {
      const card = document.createElement("div");
      card.className = "stat-card";
      card.innerHTML = `<small>${label}</small><strong>${value}</strong>`;
      grid.appendChild(card);
    });
    showScreen("stats-screen");
  }

  // ---------------------------------------------------------
  // CAREER SCREEN
  // ---------------------------------------------------------

  function renderCareer() {
    const money = $("career-money");
    const wins = $("career-wins");
    const car = $("career-car");
    if (money) money.textContent = moneyText(data.money);
    if (wins) wins.textContent = data.totalWins;
    if (car) car.textContent = currentCar().shortName;
    updateMoney();

    const list = $("course-list");
    if (!list) return;
    list.innerHTML = "";

    const screen = $("career-screen");
    let banner = $("career-season");
    if (screen && !banner) {
      banner = document.createElement("div");
      banner.id = "career-season";
      banner.className = "season-banner";
      screen.insertBefore(banner, list.parentNode === screen ? list : screen.querySelector(".subheading"));
    }
    if (banner) {
      const seasonal = seasonalRivalsFor("akina").map(id => RIVALS[id]?.name).filter(Boolean);
      banner.innerHTML = `<span>${seasonLabel()} · ${seasonMinutesLeft()} MIN LEFT IN SEASON</span>` +
        (seasonal.length ? `<small>SEASONAL CHALLENGER ON AKINA: ${seasonal.join(" + ")}</small>` : `<small>No seasonal challengers this season — the regular roster holds the mountain.</small>`);
    }

    regularCourses().forEach(course => {
      const unlocked = courseUnlocked(course.id);
      const progress = Math.round(courseProgress(course.id) * 100);
      const record = getRecord(course.id);
      const card = document.createElement("div");
      card.className = "course-card" + (unlocked ? "" : " locked");
      const repLine = unlocked
        ? (record ? `<p style="color:#ffd000;font-size:12px">BEST: ${formatTime(record.time)}</p>` : `<p style="color:#ffd000;font-size:12px">NO RECORD YET</p>`)
        : `<p class="rep-note">UNLOCKS AT ${repText(course.repRequired)}</p>`;
      card.innerHTML = `
        <h3>${course.name}</h3>
        <p>${course.location}</p>
        <p>${course.description}</p>
        <p>PROGRESS: ${progress}%</p>
        ${repLine}
        <div class="course-actions">
          <button type="button" class="race-btn" ${unlocked ? "" : "disabled"}>${unlocked ? "CHOOSE COURSE" : "LOCKED"}</button>
          <button type="button" class="mode-btn practice-btn" ${unlocked ? "" : "disabled"}>PRACTICE</button>
          <button type="button" class="mode-btn ta-btn" ${unlocked ? "" : "disabled"}>TIME ATTACK</button>
          <button type="button" class="mode-btn dt-btn" ${unlocked ? "" : "disabled"}>DRIFT TRIAL</button>
        </div>`;
      card.querySelector(".race-btn").addEventListener("click", () => {
        data.selectedCourse = course.id;
        const firstRival = course.opponents.find(id => !hasDefeated(id));
        data.selectedRival = firstRival || course.opponents[0];
        saveGame();
        renderRivals();
        showScreen("rival-screen");
      });
      card.querySelector(".practice-btn").addEventListener("click", () => {
        data.selectedCourse = course.id;
        saveGame();
        startRace(true);
      });
      card.querySelector(".ta-btn").addEventListener("click", () => {
        data.selectedCourse = course.id;
        saveGame();
        startRace(false, "timeattack");
      });
      card.querySelector(".dt-btn").addEventListener("click", () => {
        data.selectedCourse = course.id;
        saveGame();
        startRace(false, "drift");
      });
      list.appendChild(card);
    });

    const secret = secretStage();
    if (secret === "takumi" || secret === "bunta") {
      const card = document.createElement("div");
      card.className = "course-card secret-card";
      card.innerHTML = secret === "takumi" ? `
        <h3>??? — SECRET BATTLE</h3>
        <p>AKINA DOWNHILL, AFTER MIDNIGHT</p>
        <p>An old panda Trueno with a carbon hood has been seen on Akina. It has beaten everything on the mountain. It doesn't race for money. It races because someone challenged it.</p>
        <p class="rep-note">NO REP REQUIREMENT</p>
        <button type="button" class="race-btn">CHALLENGE THE GHOST</button>` : `
        <h3>BUNTA FUJIWARA — THE FINAL BATTLE</h3>
        <p>AKINA DOWNHILL</p>
        <p>The man who built the ghost is waiting. His blue Impreza 22B is the fastest thing this mountain has ever seen. Beat him, and it's yours.</p>
        <p class="rep-note">NO REP REQUIREMENT</p>
        <button type="button" class="race-btn">CHALLENGE BUNTA</button>`;
      card.querySelector(".race-btn").addEventListener("click", () => {
        data.selectedCourse = "akina";
        data.selectedRival = secret;
        saveGame();
        startRace(false);
      });
      list.appendChild(card);
    }

    if (secret === "done" && !data.ngPlus) {
      const card = document.createElement("div");
      card.className = "course-card legend-card";
      card.innerHTML = `
        <h3>★ LEGEND LICENSE — NEW GAME+</h3>
        <p>You have beaten every rival on every mountain — including the ghost, and the man who built him. The gold plate is waiting.</p>
        <p style="color:#ffd000;font-size:12px">K resets rival battles and map unlocks. You keep every car, every medal, every badge and your reputation. All rivals return stronger.</p>
        <button type="button" class="race-btn">CLAIM THE GOLD PLATE</button>`;
      card.querySelector(".race-btn").addEventListener("click", () => {
        if (!confirm("Enter New Game+? Rival battles and map unlocks reset — cars, medals, badges, money and reputation are kept. Rivals come back stronger.")) return;
        data.ngPlus = true;
        data.defeatedRivals = [];
        data.unlockedCourses = ["akina"];
        data.completedCourses = [];
        saveGame();
        checkBadges();
        renderCareer();
      });
      list.appendChild(card);
    }

    if (data.ngPlus && secret === "done") {
      const tiered = finalTierRivals();
      const atFive = tiered.filter(id => (data.defeatedTier[id] || 0) >= 5).length;
      const ready = finalStageUnlocked();
      const beaten = hasDefeated("shinji");
      const card = document.createElement("div");
      card.className = "course-card secret-card";
      if (beaten) {
        card.innerHTML = `
          <h3>MOUNT TSUBAKI — CONQUERED</h3>
          <p>KANAGAWA, JAPAN · 5.5 KM</p>
          <p>Shinji Inui has been beaten. There is nothing left on the mountain. The white Levin still runs Tsubaki every night if you want a rematch.</p>
          <p style="color:#ffd000;font-size:12px">TOUGE LEGENDS · 100%</p>
          <button type="button" class="race-btn">REMATCH SHINJI</button>`;
      } else if (ready) {
        card.innerHTML = `
          <h3>SHINJI INUI — THE LAST BATTLE</h3>
          <p>MOUNT TSUBAKI, KANAGAWA · 5.5 KM</p>
          <p>The longest mountain there is. A quiet kid from Kanagawa runs a white Levin up it — and he has never lost. Not to anyone. The mountain is open. He's waiting at the top.</p>
          <p class="rep-note">EVERY RIVAL BEATEN AT LV.5 · BOTH BOSSES DOWN</p>
          <button type="button" class="race-btn">CHALLENGE SHINJI</button>`;
      } else {
        card.innerHTML = `
          <h3>??? — THE LAST MOUNTAIN</h3>
          <p>MOUNT TSUBAKI, KANAGAWA · 5.5 KM</p>
          <p>A road leads past Akina to Kanagawa's highest pass. Word is a silent kid in a white Levin holds the summit and has never lost. The mountain only opens for a driver who has beaten every rival again at REMATCH LV.5 — the ghost and his teacher included.</p>
          <p class="rep-note">RIVALS BEATEN AT LV.5: ${atFive} / ${tiered.length} · ${hasDefeated("takumi") && hasDefeated("bunta") ? "BOSSES DEFEATED" : "BOSSES STILL STANDING"}</p>
          <button type="button" class="race-btn" disabled>LOCKED</button>`;
      }
      const btn = card.querySelector(".race-btn");
      if (!btn.disabled) {
        btn.addEventListener("click", () => {
          data.selectedCourse = "tsubaki";
          data.selectedRival = "shinji";
          saveGame();
          startRace(false);
        });
      }
      list.appendChild(card);
    }

    // BOSS BATTLES — every defeated boss keeps running the mountain.
    const bossIds = ["takumi", "bunta", "shinji"].filter(hasDefeated);
    if (bossIds.length) {
      const allBossesDown = bossIds.length === 3;
      const card = document.createElement("div");
      card.className = "course-card secret-card";
      const rows = bossIds.map(id => {
        const r = RIVALS[id];
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid rgba(255,255,255,.08);">
            <div><strong style="color:#ffd000">${r.name}</strong><br><span style="font-size:11px;opacity:.75">${r.car} · ${COURSES[r.course].name}${allBossesDown ? " · FULL POWER" : ""}</span></div>
            <button type="button" class="race-btn boss-race" data-boss="${id}">RACE</button>
          </div>`;
      }).join("");
      card.innerHTML = `
        <h3>★ BOSS BATTLES</h3>
        <p>${allBossesDown
          ? "All three bosses are back at full power — they never brake, they race you at equal power, they speed up when they fall behind, and they back off if you break away. Beat them all again if you can."
          : "The bosses you've put away. They never stop running the mountain — race any of them, anytime. Beat all three and they return at full power."}</p>
        ${rows}`;
      card.querySelectorAll(".boss-race").forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.boss;
          data.selectedCourse = RIVALS[id].course;
          data.selectedRival = id;
          if (allBossesDown) data.pendingBossRush = id;
          saveGame();
          startRace(false);
        });
      });
      list.appendChild(card);
    }
  }

  // ---------------------------------------------------------
  // RIVAL SKILL CHART
  // ---------------------------------------------------------

  function rivalChartRow(label, value, maximum, suffix) {
    const percent = clamp(value / maximum * 100, 0, 100);
    return `
      <div class="rival-chart-row">
        <span>${label}</span>
        <div class="rival-chart-track"><div class="rival-chart-fill" style="width:${percent}%"></div></div>
        <span class="rival-chart-value">${value}${suffix || ""}</span>
      </div>`;
  }

  function tierBadge(id) {
    return data.rematchTier[id] || 1;
  }

  function renderRivals() {
    const list = $("rival-list");
    if (!list) return;
    list.innerHTML = "";

    const course = currentCourse();

    course.opponents.forEach(id => {
      const rival = RIVALS[id];
      const defeated = hasDefeated(id);
      const card = document.createElement("div");
      card.className = "rival-card";
      const art = document.createElement("img");
      art.className = "rival-car-art";
      art.alt = rival.car + " illustration";
      setCarPortrait(art, RIVAL_PHOTO[rival.id] || rival.carId, rival.carColor);
      const header = document.createElement("div");
      header.className = "rival-header-art";
      const info = document.createElement("div");
      info.className = "rival-info";
      info.innerHTML = `
        <h3>${rival.name}</h3>
        <p>${rival.car}</p>
        <p class="difficulty">DIFFICULTY: ${rival.difficulty}/5</p>`;
      header.appendChild(art);
      header.appendChild(info);
      const description = document.createElement("p");
      description.className = "rival-description";
      description.textContent = rival.description;
      const chart = document.createElement("div");
      chart.className = "rival-chart";
      chart.innerHTML = `
        ${rivalChartRow("AGGRESSION", rival.aggression, 100, "%")}
        ${rivalChartRow("CORNERING", rival.cornering, 100, "%")}
        ${rivalChartRow("TOP SPEED", rival.speed, 220, "")}
        ${rivalChartRow("DIFFICULTY", Math.min(100, rival.difficulty * 20), 100, "%")}`;
      const power = document.createElement("p");
      power.className = "rival-power";
      power.textContent = "POWER " + powerRating(rival.carId, false) + (data.ngPlus ? " · NG+" : "");
      const status = document.createElement("p");
      status.textContent = defeated ? "DEFEATED · REMATCH AVAILABLE" : "REWARD: " + moneyText(rival.reward);
      const controls = document.createElement("div");

      if (defeated && rival.id !== "takumi" && rival.id !== "bunta") {
        const select = document.createElement("select");
        select.className = "tier-select";
        for (let lv = 1; lv <= 5; lv++) {
          const opt = document.createElement("option");
          opt.value = lv;
          opt.textContent = "LV." + lv + (lv === 5 ? " · MAX" : "");
          select.appendChild(opt);
        }
        select.value = tierBadge(id);
        select.addEventListener("change", () => {
          data.rematchTier[id] = Number(select.value);
          saveGame();
        });
        const note = document.createElement("span");
        note.style.cssText = "color:#9ca8b9;font-size:11px";
        note.textContent = "RIVAL LEVEL";
        controls.appendChild(note);
        controls.appendChild(select);
      }

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = defeated
        ? (rival.id === "takumi" || rival.id === "bunta" ? "REMATCH" : "REMATCH LV." + tierBadge(id))
        : "CHALLENGE";
      button.addEventListener("click", () => {
        data.selectedRival = id;
        saveGame();
        startRace(false);
      });
      controls.appendChild(button);
      card.appendChild(header);
      card.appendChild(description);
      card.appendChild(chart);
      card.appendChild(power);
      card.appendChild(status);
      card.appendChild(controls);
      list.appendChild(card);
    });

    seasonalRivalsFor(course.id).forEach(id => {
      const rival = RIVALS[id];
      if (!rival) return;
      const defeated = hasDefeated(id);
      const card = document.createElement("div");
      card.className = "rival-card";
      const art = document.createElement("img");
      art.className = "rival-car-art";
      art.alt = rival.car + " illustration";
      setCarPortrait(art, RIVAL_PHOTO[rival.id] || rival.carId, rival.carColor);
      const header = document.createElement("div");
      header.className = "rival-header-art";
      const info = document.createElement("div");
      info.className = "rival-info";
      info.innerHTML = `
        <h3>${rival.name}</h3>
        <p>${rival.car}</p>
        <p class="seasonal-tag">SEASONAL · ${currentSeason().toUpperCase()} · ${seasonMinutesLeft()} MIN LEFT</p>`;
      header.appendChild(art);
      header.appendChild(info);
      const description = document.createElement("p");
      description.className = "rival-description";
      description.textContent = rival.description;
      const status = document.createElement("p");
      status.textContent = defeated ? "ALREADY BEATEN THIS VISIT · RACE AGAIN" : "REWARD: " + moneyText(rival.reward);
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = defeated ? "RACE AGAIN" : "CHALLENGE";
      button.addEventListener("click", () => {
        data.selectedRival = id;
        saveGame();
        startRace(false);
      });
      card.appendChild(header);
      card.appendChild(description);
      card.appendChild(status);
      card.appendChild(button);
      list.appendChild(card);
    });
  }

  // ---------------------------------------------------------
  // GARAGE
  // ---------------------------------------------------------

  const PAINT_COLORS = ["#eeeeee", "#ffffff", "#111111", "#d23b34", "#e9362d", "#f5a623", "#ffd000", "#3c6e4f", "#2b4c9b", "#3f6fd8", "#526eaa", "#7a5cff", "#ff8c1a", "#26a69a"];

  function renderCarComparison() {
    const container = $("car-compare");
    if (!container) return;
    container.innerHTML = "";
    const you = currentCar();
    const yourPwr = powerRating(you.id, true);
    const head = document.createElement("div");
    head.className = "compare-row";
    head.innerHTML = `<div class="compare-name"><span>${you.shortName} · EQUIPPED</span><em>PWR ${yourPwr}</em></div>`;
    container.appendChild(head);
    Object.values(CARS)
      .filter(car => car.id !== you.id)
      .map(car => ({ car, pwr: powerRating(car.id, false) }))
      .sort((a, b) => b.pwr - a.pwr)
      .forEach(({ car, pwr }) => {
        const owned = ownsCar(car.id);
        const label = owned ? "OWNED" : carUnlockedForPurchase(car) ? carPriceText(car) : "LOCKED";
        const row = document.createElement("div");
        row.className = "compare-row";
        row.innerHTML = `<div class="compare-name"><span>${car.shortName}</span><em>PWR ${pwr} · ${label}</em></div>`;
        container.appendChild(row);
      });
  }

  function renderPaintShop() {
    let panel = $("paint-shop");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "paint-shop";
      const detail = document.querySelector(".car-detail");
      if (detail) detail.insertBefore(panel, detail.querySelector("#upgrade-list") || detail.lastElementChild);
    }
    const car = browsingCar();
    if (!ownsCar(car.id)) {
      panel.innerHTML = `<h3 class="subheading">PAINT SHOP</h3><p style="color:#9ca8b9;font-size:12px">Buy this car to paint it.</p>`;
      return;
    }
    const active = getCarColor(car);
    panel.innerHTML = `<h3 class="subheading">PAINT SHOP</h3>
      <div class="paint-row">${PAINT_COLORS.map(c =>
        `<div class="paint-swatch${c === active ? " active" : ""}" data-color="${c}" style="background:${c}"></div>`).join("")}
      </div>
      <p style="color:#9ca8b9;font-size:11px">Paint is free — it's your car.</p>`;
    panel.querySelectorAll(".paint-swatch").forEach(swatch => {
      swatch.addEventListener("click", () => {
        data.paint[car.id] = swatch.dataset.color;
        saveGame();
        renderGarage();
      });
    });
  }

  function startTestDrive(carId) {
    if (!CARS[carId] || ownsCar(carId)) return;
    data.testDriveReturn = data.selectedCar;
    data.selectedCar = carId;
    saveGame();
    startRace(true, null);
  }

  function endTestDrive() {
    if (!data.testDriveReturn) return;
    if (ownsCar(data.testDriveReturn)) {
      data.selectedCar = data.testDriveReturn;
    }
    delete data.testDriveReturn;
    saveGame();
  }

  function sellCar(carId) {
    const car = CARS[carId];
    if (!car || !ownsCar(carId) || data.selectedCar === carId) return;
    if (car.price <= 0) return;
    if (data.ownedCars.length <= 1) {
      alert("You can't sell your only car!");
      return;
    }
    const value = Math.floor(car.price * 0.6);
    if (!confirm("Sell the " + car.shortName + " for " + moneyText(value) + "? Upgrades on it are kept in case you buy it back.")) return;
    data.ownedCars = data.ownedCars.filter(id => id !== carId);
    addMoney(value);
    saveGame();
    renderGarage();
  }

  function openBuyConfirm(car) {
    const existing = $("buy-confirm-overlay");
    if (existing) existing.remove();
    const price = dealerPrice(car);
    const repCost = car.repRequired || 0;
    const repOnly = car.price === 0 && repCost > 0;
    const moneyAfter = data.money - price;
    const repAfter = Math.max(0, data.totalDriftPoints - repCost);
    const overlay = document.createElement("div");
    overlay.id = "buy-confirm-overlay";
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="buy-modal">
        <h3>BUY ${car.shortName}?</h3>
        <div class="buy-modal-rows">
          <div><span>PRICE</span><strong>${repOnly ? repText(repCost) : moneyText(price)}</strong></div>
          ${!repOnly && repCost > 0 ? `<div><span>REP COST</span><strong>${repText(repCost)}</strong></div>` : ""}
          ${repOnly ? "" : `<div><span>MONEY AFTER</span><strong class="${moneyAfter < 0 ? "bad" : "good"}">${moneyText(moneyAfter)}</strong></div>`}
          ${repCost > 0 ? `<div><span>REP AFTER</span><strong class="${repAfter === 0 ? "bad" : ""}">${repText(repAfter)}</strong></div>` : ""}
        </div>
        <p class="buy-modal-note">${car.description}</p>
        <div class="buy-modal-actions">
          <button type="button" id="buy-confirm-yes">CONFIRM BUY</button>
          <button type="button" id="buy-confirm-no">CANCEL</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", ev => { if (ev.target === overlay) overlay.remove(); });
    overlay.querySelector("#buy-confirm-no").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#buy-confirm-yes").addEventListener("click", () => {
      if (!spendMoney(price)) { overlay.remove(); alert("Not enough money!"); return; }
      if (repCost > 0) {
        data.totalDriftPoints = Math.max(0, data.totalDriftPoints - repCost);
        ensureCourseUnlocks();
        updateMoney();
      }
      data.ownedCars.push(car.id);
      data.selectedCar = car.id;
      browseCarId = null;
      saveGame();
      checkBadges();
      overlay.remove();
      renderGarage();
      confettiBurst();
    });
  }

  function confettiBurst() {
    try {
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:10000;";
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      document.body.appendChild(canvas);
      const ctx = canvas.getContext("2d");
      const colors = ["#ff8500", "#ffb13b", "#ffd000", "#ffffff", "#ff5a3c", "#7ee08a"];
      const parts = [];
      for (let i = 0; i < 150; i++) {
        parts.push({
          x: canvas.width / 2 + (Math.random() - 0.5) * 160,
          y: canvas.height * 0.35,
          vx: (Math.random() - 0.5) * 14,
          vy: -7 - Math.random() * 9,
          w: 5 + Math.random() * 6,
          h: 8 + Math.random() * 8,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.3,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 1
        });
      }
      const start = performance.now();
      (function frame() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = false;
        parts.forEach(p => {
          p.vy += 0.32;
          p.vx *= 0.99;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vr;
          p.life -= 0.008;
          if (p.y < canvas.height + 40 && p.life > 0) {
            alive = true;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
          }
        });
        if (alive && performance.now() - start < 3500) requestAnimationFrame(frame);
        else canvas.remove();
      })();
    } catch (err) {}
  }

  let browseCarId = null;

  function browsingCar() {
    if (browseCarId && CARS[browseCarId] && !ownsCar(browseCarId)) return CARS[browseCarId];
    return currentCar();
  }

  function renderGarage() {
    ensureMenuStyles();
    const list = $("car-list");
    if (list) {
      list.innerHTML = "";
      Object.values(CARS).forEach(car => {
        const owned = ownsCar(car.id);
        const selected = data.selectedCar === car.id;
        const purchasable = carUnlockedForPurchase(car);
        const card = document.createElement("div");
        card.className = "car-option" + (selected ? " selected" : "") + (browseCarId === car.id && !selected ? " browsing" : "");
        const art = document.createElement("img");
        art.className = "garage-car-art";
        setCarPortrait(art, car.model, getCarColor(car));
        art.alt = car.name + " illustration";
        const info = document.createElement("div");
        info.className = "garage-car-info";
        const title = document.createElement("strong");
        title.textContent = car.shortName;
        const status = document.createElement("span");
        if (owned) {
          status.textContent = selected ? "SELECTED" : "OWNED";
        } else if (purchasable) {
          const discount = dealerFeatured()?.id === car.id;
          status.textContent = carPriceText(car) + (discount ? " · DEALER SPECIAL -30%" : "");
        } else {
          status.className = "lock-tag";
          const rivalName = RIVALS[car.unlockRival]?.name || "its rival";
          const rivalDone = !car.unlockRival || hasDefeated(car.unlockRival);
          const repMissing = Math.max(0, (car.repRequired || 0) - Math.floor(data.totalDriftPoints));
          const bits = [];
          if (!rivalDone) bits.push("DEFEAT " + rivalName);
          if (repMissing > 0) bits.push(repText(repMissing) + " MORE REP");
          status.textContent = "🔒 " + (bits.length ? bits.join(" · ") : "REQUIREMENTS NOT MET");
        }
        const description = document.createElement("span");
        const power = "PWR " + powerRating(car.id, ownsCar(car.id));
        if (!owned && !purchasable && car.repRequired > 0) {
          description.textContent = power + " · " + repText(car.repRequired) + " REQUIRED · TOP SPEED " + car.speed + " KM/H";
        } else {
          description.textContent = power + " · TOP SPEED " + car.speed + " KM/H";
        }
        info.appendChild(title);
        info.appendChild(status);
        info.appendChild(description);
        card.appendChild(art);
        card.appendChild(info);
        if (!owned && purchasable) {
          const testBtn = document.createElement("button");
          testBtn.type = "button";
          testBtn.textContent = "TEST DRIVE";
          testBtn.style.cssText = "margin-top:8px;padding:6px 10px;border:1px solid #455168;background:#1c2534;color:#ffd000;font:10px Orbitron;cursor:pointer;";
          testBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            startTestDrive(car.id);
          });
          card.appendChild(testBtn);
        }
        if (owned && !selected && car.price > 0 && data.ownedCars.length > 1) {
          const sellBtn = document.createElement("button");
          sellBtn.type = "button";
          sellBtn.textContent = "SELL " + moneyText(Math.floor(car.price * 0.6));
          sellBtn.style.cssText = "margin-top:8px;margin-left:8px;padding:6px 10px;border:1px solid #6b3030;background:#2a1717;color:#ff9d8a;font:10px Orbitron;cursor:pointer;";
          sellBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            sellCar(car.id);
          });
          card.appendChild(sellBtn);
        }
        card.addEventListener("click", () => {
          if (owned) {
            data.selectedCar = car.id;
            browseCarId = null;
            saveGame();
            renderGarage();
            return;
          }
          browseCarId = car.id;
          renderGarage();
        });
        list.appendChild(card);
      });
    }

    const featured = dealerFeatured();
    let dealer = $("dealer-banner");
    const garageScreen = $("garage-screen");
    if (garageScreen && featured) {
      if (!dealer) {
        dealer = document.createElement("div");
        dealer.id = "dealer-banner";
        dealer.className = "dealer-banner";
        garageScreen.insertBefore(dealer, garageScreen.querySelector(".garage-layout"));
      }
      const ownedTag = ownsCar(featured.id) ? " — YOU OWN IT" : "";
      dealer.innerHTML = `SEASON DEALER SPECIAL: <em>${featured.shortName}</em> — ${moneyText(Math.floor(featured.price * 0.7))} (30% OFF)${ownedTag}`;
    }

    const preview = $("car-preview");
    if (preview) {
      preview.style.position = "relative";
      let stage = preview.querySelector(".garage-photo-stage");
      if (!stage) {
        stage = document.createElement("div");
        stage.className = "garage-photo-stage";
        preview.appendChild(stage);
      }
      let previewArt = preview.querySelector(".garage-preview-art");
      if (!previewArt) {
        previewArt = document.createElement("img");
        previewArt.className = "garage-preview-art";
        stage.appendChild(previewArt);
      } else if (previewArt.parentNode !== stage) {
        stage.appendChild(previewArt);
      }
      const shown = browsingCar();
      setCarPortrait(previewArt, shown.model, getCarColor(shown));
      previewArt.alt = shown.name + " preview";
    }
    const shownCar = browsingCar();
    if ($("preview-name")) $("preview-name").textContent = shownCar.shortName;
    if ($("detail-name")) $("detail-name").textContent = shownCar.name;
    if ($("detail-desc")) $("detail-desc").textContent = shownCar.description;
    if ($("car-price")) {
      const priceEl = $("car-price");
      priceEl.textContent = ownsCar(shownCar.id) ? "OWNED" : (carUnlockedForPurchase(shownCar) ? carPriceText(shownCar) : carPriceText(shownCar) + " — LOCKED");
      let buyBtn = $("car-buy-btn");
      if (!buyBtn) {
        buyBtn = document.createElement("button");
        buyBtn.id = "car-buy-btn";
        buyBtn.type = "button";
        buyBtn.className = "car-buy-btn";
        buyBtn.textContent = "BUY";
        priceEl.parentNode.insertBefore(buyBtn, priceEl.nextSibling);
      }
      const canBuy = !ownsCar(shownCar.id) && carUnlockedForPurchase(shownCar);
      buyBtn.style.display = canBuy ? "" : "none";
      buyBtn.onclick = () => {
        if (ownsCar(shownCar.id) || !carUnlockedForPurchase(shownCar)) return;
        buyBtn.classList.remove("buy-flash");
        void buyBtn.offsetWidth;
        buyBtn.classList.add("buy-flash");
        openBuyConfirm(shownCar);
      };
    }
    if ($("car-stats")) {
      const chartRow = (label, val, max, suffix) => `<div class="rival-chart-row">
        <span>${label}</span>
        <div class="rival-chart-track"><div class="rival-chart-fill" style="width:${Math.round(Math.min(100, (val / max) * 100))}%"></div></div>
        <span class="rival-chart-value">${val}${suffix || ""}</span></div>`;
      const reqBits = [];
      if (shownCar.unlockRival) reqBits.push((hasDefeated(shownCar.unlockRival) ? "✔ " : "✘ ") + "DEFEAT " + (RIVALS[shownCar.unlockRival]?.name || shownCar.unlockRival));
      if (shownCar.repRequired > 0) reqBits.push((data.totalDriftPoints >= shownCar.repRequired ? "✔ " : "✘ ") + repText(shownCar.repRequired) + " REP (SPENT ON PURCHASE)");
      $("car-stats").innerHTML = `<div class="rival-chart">
        ${chartRow("TOP SPEED", shownCar.speed, 220, " KM/H")}
        ${chartRow("ACCELERATION", shownCar.acceleration, 120)}
        ${chartRow("HANDLING", shownCar.handling, 100)}
        ${chartRow("DRIFT", shownCar.drift, 100)}
      </div>
      <div class="car-req-box">
        PRICE <strong>${carPriceText(shownCar)}</strong><br>
        REQUIREMENTS: ${reqBits.length ? reqBits.join(" · ") : "NONE — BUY ANYTIME"}<br>
        ${shownCar.perk ? `PERK <strong style="color:#ffd000">${shownCar.perk.label}</strong><br>` : ""}
        YOU HAVE <strong>${moneyText(data.money)}</strong> · <strong>${repText(data.totalDriftPoints)}</strong>
      </div>`;
    }

    let compare = $("car-compare");
    if (!compare) {
      compare = document.createElement("div");
      compare.id = "car-compare";
      compare.className = "car-compare";
      compare.innerHTML = "<h4>COMPARE WITH OTHER CARS</h4>";
      const detail = document.querySelector(".car-detail");
      if (detail) {
        detail.insertBefore(compare, detail.querySelector(".subheading") || detail.lastElementChild);
      }
    }
    renderCarComparison();
    renderPaintShop();

    const upgrades = $("upgrade-list");
    if (upgrades) {
      upgrades.innerHTML = "";
      const garageCar = browsingCar();
      if (!ownsCar(garageCar.id)) {
        upgrades.innerHTML = `<div class="upgrade-row"><span>OWNERSHIP REQUIRED — BUY THIS CAR TO UPGRADE IT</span></div>`;
        upgrades.dataset.car = garageCar.id;
      } else Object.entries(UPGRADES).forEach(([id, upgrade]) => {
        const level = upgradesFor(garageCar.id)[id] || 0;
        const cost = upgrade.price * (level + 1);
        const row = document.createElement("div");
        row.className = "upgrade-row";
        if (id === "turbo" && carTurboBlocked(garageCar.id)) {
          row.innerHTML = `<span>${upgrade.name} · N/A — MECHANICAL TUNING, KEEPS IT NATURALLY ASPIRATED</span>
            <button type="button" disabled>NO TURBO</button>`;
          upgrades.appendChild(row);
          return;
        }
        if (id === "turbo" && level === 0 && CARS[garageCar.id] && CARS[garageCar.id].stockTurbo) {
          row.innerHTML = `<span>${upgrade.name} · LEVEL 0/5 — STOCK TURBO ALREADY SPOOLS</span>
            <button type="button">${moneyText(cost)}</button>`;
          row.querySelector("button").addEventListener("click", () => {
            if (!spendMoney(cost)) {
              alert("Not enough money!");
              return;
            }
            setUpgradeLevel(garageCar.id, id, 1);
            saveGame();
            renderGarage();
          });
          upgrades.appendChild(row);
          return;
        }
        row.innerHTML = `<span>${upgrade.name} · LEVEL ${level}/5</span>
          <button type="button" ${level >= 5 ? "disabled" : ""}>${level >= 5 ? "MAX" : moneyText(cost)}</button>`;
        row.querySelector("button").addEventListener("click", () => {
          if (level >= 5) return;
          if (!spendMoney(cost)) {
            alert("Not enough money!");
            return;
          }
          setUpgradeLevel(garageCar.id, id, level + 1);
          saveGame();
          renderGarage();
        });
        upgrades.appendChild(row);
      });
    }

    updateMoney();
  }

  // ---------------------------------------------------------
  // MENU BUTTON WIRING (delegated — always works)
  // ---------------------------------------------------------

  document.addEventListener("click", event => {
    if (event.target.closest("#career-btn")) {
      renderCareer();
      showScreen("career-screen");
      return;
    }
    if (event.target.closest("#garage-menu-btn")) {
      renderGarage();
      showScreen("garage-screen");
      return;
    }
    if (event.target.closest("#settings-menu-btn")) {
      openSettings();
      return;
    }
    if (event.target.closest("#twop-menu-btn")) {
      openTwoPlayerSetup();
      return;
    }
    if (event.target.closest("#twop-start")) {
      startTwoPlayerFromSetup();
      return;
    }
    if (event.target.closest("#trophy-menu-btn")) {
      openTrophies();
      return;
    }
    if (event.target.closest("#stats-menu-btn")) {
      openStats();
      return;
    }
    if (event.target.closest("#endless-menu-btn")) {
      startEndless();
      return;
    }
    if (event.target.closest("#radio-url-save")) {
      const input = $("setting-radio-url");
      if (input) {
        const url = input.value.trim();
        if (!url) {
          alert("Paste a DIRECT link to an audio file (.mp3 / .ogg / .wav) — not a page like YouTube.");
        } else if (!/^https?:\/\//i.test(url)) {
          alert("That doesn't look like a URL — it should start with https://");
        } else if ((data.settings.customSongs || []).some(s => s.url === url)) {
          alert("That song is already in your playlist.");
        } else {
          let name = "Custom song";
          try {
            const tail = decodeURIComponent(url.split("?")[0].split("/").pop() || "");
            const cleaned = tail.replace(/\.(mp3|ogg|wav|m4a|opus)$/i, "").replace(/[_-]+/g, " ").trim();
            if (cleaned) name = cleaned.slice(0, 48);
          } catch (error) {}
          if (!Array.isArray(data.settings.customSongs)) data.settings.customSongs = [];
          data.settings.customSongs.push({ name, url });
          saveGame();
          input.value = "";
          renderPlaylistManager();
          updateRadio();
          flashSaved();
          alert(`"${name}" added to the race playlist! It plays ONLY during races when RACE MUSIC is ON.`);
        }
      }
      return;
    }
    const plBtn = event.target.closest(".pl-btn");
    if (plBtn) {
      const action = plBtn.getAttribute("data-action");
      if (action === "add" || action === "remove") {
        const file = plBtn.getAttribute("data-file");
        if (!Array.isArray(data.settings.playlist)) data.settings.playlist = [];
        if (action === "add" && !data.settings.playlist.includes(file)) {
          data.settings.playlist.push(file);
        } else if (action === "remove") {
          data.settings.playlist = data.settings.playlist.filter(f => f !== file);
        }
        saveGame();
        renderPlaylistManager();
        updateRadio();
        flashSaved();
      } else if (action === "remove-custom") {
        const index = parseInt(plBtn.getAttribute("data-index"), 10);
        if (Array.isArray(data.settings.customSongs) && data.settings.customSongs[index]) {
          data.settings.customSongs.splice(index, 1);
          saveGame();
          renderPlaylistManager();
          updateRadio();
          flashSaved();
        }
      }
      return;
    }
    if (event.target.closest("#save-export")) {
      try {
        const code = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
        prompt("Your save code — copy and keep it safe:", code);
      } catch (error) {
        alert("Export failed: " + error.message);
      }
      return;
    }
    if (event.target.closest("#save-import")) {
      const code = prompt("Paste a save code (this replaces your current save):");
      if (!code) return;
      try {
        const json = decodeURIComponent(escape(atob(code.trim())));
        const imported = JSON.parse(json);
        applyImportedSave(imported);
        alert("Save imported! Money: " + moneyText(data.money));
      } catch (error) {
        alert("Import failed: " + error.message);
      }
      return;
    }
    if (event.target.closest("#save-cloud-up")) {
      if (!CLOUD_DB_URL) {
        alert("Cloud sync is not wired up yet — the database URL is missing from the build.");
        return;
      }
      const code = cloudCode();
      fetch(CLOUD_DB_URL.replace(/\/+$/, "") + "/saves/" + code + ".json", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      }).then(response => {
        if (!response.ok) throw new Error("HTTP " + response.status);
        prompt("Uploaded! Your cloud code — entering it on a PC MOVES the save there (one download, then the code is used up):", code);
      }).catch(error => {
        alert("Cloud upload failed: " + error.message);
      });
      return;
    }
    if (event.target.closest("#save-cloud-down")) {
      if (!CLOUD_DB_URL) {
        alert("Cloud sync is not wired up yet — the database URL is missing from the build.");
        return;
      }
      const code = prompt("Enter your cloud code:");
      if (!code) return;
      fetch(CLOUD_DB_URL.replace(/\/+$/, "") + "/saves/" + code.trim().toUpperCase() + ".json")
        .then(response => {
          if (!response.ok) throw new Error(response.status === 404 ? "no save found for that code" : "HTTP " + response.status);
          return response.json();
        })
        .then(cloudSave => {
          applyImportedSave(cloudSave);
          return fetch(CLOUD_DB_URL.replace(/\/+$/, "") + "/saves/" + code.trim().toUpperCase() + ".json", { method: "DELETE" }).catch(() => null);
        })
        .then(deleted => {
          if (deleted && deleted.ok) {
            alert("Save moved to this PC! Money: " + moneyText(data.money) + "\n\nThe cloud code is now used up. Upload again from this PC to move the save somewhere else.");
          } else {
            alert("Save loaded! Money: " + moneyText(data.money) + "\n\nHeads up: the cloud copy couldn't be removed, so the code still works.");
          }
        })
        .catch(error => {
          alert("Cloud download failed: " + error.message);
        });
      return;
    }
    if (event.target.closest("#continue-btn")) {
      if (data.testDriveReturn) endTestDrive();
      if (lastResult && lastResult.mode === "2p") {
        startRace2P(race.p1CarId, race.p2CarId);
        return;
      }
      if (lastResult && lastResult.mode === "endless") {
        startEndless();
        return;
      }
      if (lastResult && lastResult.againMode) {
        startRace(false, lastResult.againMode);
        return;
      }
      renderCareer();
      showScreen("career-screen");
      return;
    }
    if (event.target.closest("#result-ghost-btn")) {
      if (data.testDriveReturn) endTestDrive();
      if (last2PGhost) {
        if (data.selectedCourse !== last2PGhost.course) {
          data.selectedCourse = last2PGhost.course;
          saveGame();
        }
        startRace(false, "timeattack");
        race.ghost = { carId: last2PGhost.carId, samples: last2PGhost.samples };
      }
      return;
    }
    if (event.target.closest("#result-menu-btn")) {
      if (data.testDriveReturn) endTestDrive();
      backToMenu();
      return;
    }
    if (event.target.closest(".back-btn")) {
      if (race.finished && data.testDriveReturn) endTestDrive();
      backToMenu();
      return;
    }
  });

  function applyImportedSave(imported) {
    if (!imported || typeof imported.money !== "number" || !Array.isArray(imported.ownedCars)) {
      throw new Error("not a Touge Legends save");
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(imported));
    Object.assign(data, loadSave());
    updateMoney();
    applySpeedUnitLabels();
    applyDisplayScale();
    applyScreenFill();
    syncAudioToggles();
    renderCareer();
    renderGarage();
    saveGame();
    flashSaved();
  }

  function cloudCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
    return code;
  }

  function startTwoPlayerFromSetup() {
    try {
      const car1 = twopSel.p1 || data.selectedCar;
      const car2 = twopSel.p2 || "s13";
      startRace2P(car1, car2);
    } catch (error) {
      console.error("2 player start failed:", error);
      alert("2 player race failed to start — see the console (F12) for details.");
    }
  }

  document.addEventListener("change", event => {
    const id = event.target?.id;
    if (id === "setting-units") {
      data.settings.units = event.target.value;
      saveGame();
      applySpeedUnitLabels();
      flashSaved();
    } else if (id === "setting-minimap") {
      data.settings.minimap = event.target.value;
      saveGame();
      flashSaved();
    } else if (id === "setting-graphics") {
      data.settings.graphics = event.target.value;
      saveGame();
      flashSaved();
    } else if (id === "setting-shake") {
      data.settings.shake = Number(event.target.value) / 100;
      const label = $("setting-shake-value");
      if (label) label.textContent = event.target.value + "%";
      saveGame();
      flashSaved();
    } else if (id === "setting-display") {
      data.settings.displaySize = event.target.value;
      saveGame();
      applyDisplayScale();
      flashSaved();
    } else if (id === "setting-screenfill") {
      setScreenFill(event.target.value);
      flashSaved();
    } else if (id === "setting-difficulty") {
      data.settings.difficulty = event.target.value;
      saveGame();
      flashSaved();
    } else if (id === "setting-transmission") {
      data.settings.transmission = event.target.value;
      saveGame();
      flashSaved();
    } else if (id === "setting-traffic") {
      data.settings.traffic = event.target.value === "on";
      saveGame();
      flashSaved();
    } else if (id === "setting-sound") {
      data.settings.sound = event.target.value === "on";
      saveGame();
      syncAudioToggles();
      flashSaved();
    } else if (id === "setting-music") {
      data.settings.music = event.target.value === "on";
      saveGame();
      syncAudioToggles();
      flashSaved();
    }
  });

  document.addEventListener("input", event => {
    if (event.target?.id === "setting-shake") {
      const label = $("setting-shake-value");
      if (label) label.textContent = event.target.value + "%";
    }
  });

  function injectMainMenuButtons() {
    const garageBtn = $("garage-menu-btn");
    if (!garageBtn) return;
    const defs = [
      ["twop-menu-btn", "2 PLAYER VS"],
      ["endless-menu-btn", "ENDLESS DOWNHILL"],
      ["trophy-menu-btn", "TROPHIES"],
      ["stats-menu-btn", "STATS"],
      ["settings-menu-btn", "SETTINGS"]
    ];
    let anchor = garageBtn;
    defs.forEach(([id, label]) => {
      if ($(id)) {
        anchor = $(id);
        return;
      }
      const button = document.createElement("button");
      button.id = id;
      button.className = "secondary-button";
      button.textContent = label;
      anchor.insertAdjacentElement("afterend", button);
      anchor = button;
    });
  }

  function injectProfileRep() {
    const profile = document.querySelector(".profile");
    if (!profile || $("profile-rep")) return;
    const stats = document.createElement("div");
    stats.className = "profile-stats";
    const moneyBox = document.createElement("div");
    moneyBox.className = "profile-stat";
    const moneyLabel = document.createElement("div");
    moneyLabel.textContent = "MONEY";
    const cash = $("cash");
    if (cash) {
      moneyBox.appendChild(moneyLabel);
      moneyBox.appendChild(cash);
    }
    const repBox = document.createElement("div");
    repBox.className = "profile-stat";
    const repLabel = document.createElement("div");
    repLabel.textContent = "REPUTATION";
    const repValue = document.createElement("strong");
    repValue.id = "profile-rep";
    repValue.style.color = "#ffb13b";
    repBox.appendChild(repLabel);
    repBox.appendChild(repValue);
    if (cash) stats.appendChild(moneyBox);
    stats.appendChild(repBox);
    profile.appendChild(stats);
  }
  // ---------------------------------------------------------
  // HUD HELPERS
  // ---------------------------------------------------------

  function hudText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function hudWidth(id, value) {
    const el = $(id);
    if (el) el.style.width = clamp(value, 0, 100) + "%";
  }

  function hudNeedle(id, degrees) {
    const el = $(id);
    if (el) el.style.transform = `translate(-50%,-100%) rotate(${degrees}deg)`;
  }

  // ---------------------------------------------------------
  // PAUSE OVERLAY (with power rating + mode-aware buttons)
  // ---------------------------------------------------------

  function pausePowerLine() {
    if (race.mode === "2p") {
      return `POWER — P1 ${powerRating(race.p1CarId)} · P2 ${powerRating(race.p2CarId)}`;
    }
    if (race.mode === "endless") {
      return `DISTANCE ${Math.floor(race.distance)} M · RECORD ${Math.floor(data.endlessBest.dist)} M`;
    }
    if (race.practice) {
      return `POWER RATING ${powerRating(data.selectedCar)}`;
    }
    const rival = currentRival();
    return `POWER — YOU ${powerRating(data.selectedCar)} · ${rival.name} ${powerRating(rival.carId, false)}`;
  }

  function buildPauseOverlayHTML() {
    return `
      <div id="race-pause-overlay" style="position:absolute;inset:0;z-index:100;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.78);pointer-events:auto;">
        <div style="width:min(370px,86%);padding:30px 26px;text-align:center;background:linear-gradient(145deg,#202833,#0b1017);border:2px solid #ff8500;border-radius:7px;box-shadow:0 10px 45px rgba(0,0,0,.65);color:white;">
          <div style="font-family:Orbitron,Arial,sans-serif;font-size:29px;font-weight:900;letter-spacing:4px;color:#ff8500;margin-bottom:8px;">PAUSED</div>
          <div id="pause-power" style="font-family:Orbitron,Arial,sans-serif;font-size:12px;color:#ffd000;letter-spacing:1px;margin-bottom:8px;"></div>
          <div style="font-family:Rajdhani,Arial,sans-serif;font-size:15px;color:#c9d0d8;margin-bottom:24px;">RACE SUSPENDED</div>
          <button id="pause-resume-button" type="button" style="display:block;width:100%;padding:13px 10px;margin:9px 0;border:0;border-radius:4px;background:#ff8500;color:#111;font-family:Orbitron,Arial,sans-serif;font-weight:bold;font-size:13px;letter-spacing:1px;cursor:pointer;">CONTINUE RACE</button>
          <button id="pause-restart-button" type="button" style="display:block;width:100%;padding:13px 10px;margin:9px 0;border:1px solid #ffb45e;border-radius:4px;background:#4a3520;color:#ffd9a8;font-family:Orbitron,Arial,sans-serif;font-weight:bold;font-size:12px;letter-spacing:1px;cursor:pointer;">RESTART RACE</button>
          <button id="pause-menu-button" type="button" style="display:block;width:100%;padding:13px 10px;margin:9px 0;border:1px solid #929ba6;border-radius:4px;background:#303b49;color:white;font-family:Orbitron,Arial,sans-serif;font-weight:bold;font-size:12px;letter-spacing:1px;cursor:pointer;">RETURN TO MENU</button>
          <div style="color:#929ba6;font-family:Rajdhani,Arial,sans-serif;font-size:12px;margin-top:15px;">PRESS M TO RESUME</div>
        </div>
      </div>`;
  }

  function buildMinimapPanelHTML(for2p = false) {
    if (for2p) {
      return `
      <div id="hud-minimap-panel-p1" style="position:absolute;left:10px;bottom:96px;width:126px;height:126px;pointer-events:none;z-index:40;">
        <canvas id="hud-minimap-p1" width="118" height="118" style="display:block;width:118px;height:118px;"></canvas>
      </div>
      <div id="hud-minimap-panel-p2" style="position:absolute;right:10px;bottom:96px;width:126px;height:126px;pointer-events:none;z-index:40;">
        <canvas id="hud-minimap-p2" width="118" height="118" style="display:block;width:118px;height:118px;"></canvas>
      </div>`;
    }
    return `
      <div id="hud-minimap-panel" style="position:absolute;left:12px;bottom:96px;width:196px;height:196px;pointer-events:none;z-index:40;">
        <canvas id="hud-minimap" width="180" height="180" style="display:block;width:180px;height:180px;"></canvas>
      </div>`;
  }

  function attachMinimapAndPause() {
    minimapCanvas = $("hud-minimap");
    minimapContext = minimapCanvas?.getContext("2d");
    minimapCanvasP1 = $("hud-minimap-p1");
    minimapContextP1 = minimapCanvasP1?.getContext("2d");
    minimapCanvasP2 = $("hud-minimap-p2");
    minimapContextP2 = minimapCanvasP2?.getContext("2d");
    pauseOverlay = $("race-pause-overlay");

    $("pause-resume-button")?.addEventListener("click", resumeRace);

    $("pause-restart-button")?.addEventListener("click", () => {
      if (race.mode === "2p") {
        startRace2P(race.p1CarId, race.p2CarId);
      } else if (race.mode === "endless") {
        startEndless();
      } else {
        startRace(race.practice, race.mode !== "single" ? race.mode : null);
      }
    });

    $("pause-menu-button")?.addEventListener("click", () => {
      if (race.mode === "endless" && !race.finished) {
        finishEndless();
        return;
      }
      backToMenu();
    });

    applySpeedUnitLabels();
  }

  function createRaceHUD() {
    const container = document.querySelector(".game-container");
    if (!container) return;
    container.querySelector(".arcade-race-hud")?.remove();
    container.querySelector(".race-hud")?.setAttribute("hidden", "");
    container.querySelector(".race-bottom")?.setAttribute("hidden", "");
    if (getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    const hud = document.createElement("div");
    hud.className = "arcade-race-hud";
    hud.style.position = "absolute";
    hud.style.inset = "0";
    hud.style.zIndex = "20";
    hud.style.pointerEvents = "none";
    hud.innerHTML = `
      <div class="arcade-hud-top">
        <div class="arcade-hud-panel opponent-panel">
          <div class="opponent-names">
            <span>PLAYER</span>
            <span id="hud-opponent-name">RIVAL</span>
          </div>
          <div class="advantage-track">
            <div class="advantage-center"></div>
            <div class="advantage-fill" id="hud-advantage-fill"></div>
          </div>
          <div class="advantage-caption">
            <span>YOU LEAD</span>
            <span id="hud-gap">EVEN</span>
            <span>RIVAL LEADS</span>
          </div>
        </div>
        <div class="arcade-hud-panel race-clock-panel">
          <div class="arcade-hud-label">RACE TIME</div>
          <div class="race-clock" id="hud-race-time">00:00.00</div>
          <div class="race-section-time" id="hud-section-time">SECTION 1 · 00:00.00</div>
        </div>
        <div class="arcade-hud-panel race-position-panel">
          <div class="arcade-hud-label">POSITION</div>
          <div class="race-position" id="hud-position">1ST</div>
          <div class="arcade-hud-label" id="hud-lap-distance">0%</div>
        </div>
      </div>
      <div class="rival-dialogue" id="hud-rival-dialogue"></div>
      <div class="arcade-race-message" id="hud-message">3</div>
      <div class="arcade-pause-hint">ESC · PAUSE &nbsp; R · RESTART</div>
      <div class="race-progress-wrap" style="position:absolute;left:224px;right:236px;bottom:10px;height:6px;margin:0;z-index:25;">
        <div class="race-progress-fill" id="hud-progress" style="height:100%;"></div>
      </div>
      <div class="arcade-hud-bottom">
        <div class="arcade-hud-panel drift-panel">
          <div class="arcade-hud-label">DRIFT POINTS</div>
          <div class="drift-score-value" id="hud-drift-score">0</div>
          <div class="drift-combo" id="hud-combo">1.0x COMBO</div>
          <div class="drift-status" id="hud-drift-status">READY</div>
        </div>
        <div class="arcade-hud-panel boost-panel" style="position:absolute;left:12px;top:148px;width:196px;margin:0;z-index:25;">
          <div class="boost-heading"><span>BOOST</span><strong id="hud-boost-number">100%</strong></div>
          <div class="arcade-boost-track"><div class="arcade-boost-fill" id="hud-boost-fill"></div></div>
          <div class="drift-status">SHIFT · USE BOOST</div>
        </div>
      </div>
      ${buildMinimapPanelHTML()}
      ${buildPauseOverlayHTML()}`;
    container.appendChild(hud);
    attachMinimapAndPause();
    if (data.settings.transmission === "manual") {
      const controls = document.querySelector(".race-controls");
      if (controls) {
        controls.textContent = "W / \u2191 ACCELERATE   S / \u2193 BRAKE   A D / \u2190 \u2192 STEER   SPACE DRIFT   SHIFT BOOST   E SHIFT UP   Q SHIFT DOWN   R RESTART";
      }
    }
    if (race.mode === "endless") {
      const restart = $("pause-restart-button");
      if (restart) restart.textContent = "NEW ENDLESS RUN";
      const menu = $("pause-menu-button");
      if (menu) menu.textContent = "END RUN · SAVE RECORD";
    }
  }

  function createRaceHUD2P() {
    const container = document.querySelector(".game-container");
    if (!container) return;
    container.querySelector(".arcade-race-hud")?.remove();
    container.querySelector(".race-hud")?.setAttribute("hidden", "");
    container.querySelector(".race-bottom")?.setAttribute("hidden", "");
    if (getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    const hud = document.createElement("div");
    hud.className = "arcade-race-hud";
    hud.style.position = "absolute";
    hud.style.inset = "0";
    hud.style.zIndex = "20";
    hud.style.pointerEvents = "none";
    hud.innerHTML = `
      <div class="arcade-hud-top">
        <div class="arcade-hud-panel opponent-panel">
          <div class="opponent-names"><span>PLAYER 1</span><span>PLAYER 2</span></div>
          <div class="advantage-track">
            <div class="advantage-center"></div>
            <div class="advantage-fill" id="hud-advantage-fill"></div>
          </div>
          <div class="advantage-caption"><span>P1 LEADS</span><span id="hud-gap">EVEN</span><span>P2 LEADS</span></div>
        </div>
        <div class="arcade-hud-panel race-clock-panel">
          <div class="arcade-hud-label">RACE TIME</div>
          <div class="race-clock" id="hud-race-time">00:00.00</div>
          <div class="race-section-time" id="hud-section-time">SECTION 1 · 00:00.00</div>
        </div>
        <div class="arcade-hud-panel race-position-panel">
          <div class="arcade-hud-label">LEADER</div>
          <div class="race-position" id="hud-position">—</div>
          <div class="arcade-hud-label" id="hud-lap-distance">0%</div>
        </div>
      </div>
      <div class="arcade-race-message" id="hud-message">3</div>
      <div class="arcade-pause-hint">ESC · PAUSE &nbsp; R · RESTART</div>
      <div class="race-progress-wrap" style="position:absolute;left:224px;right:236px;bottom:10px;height:6px;margin:0;z-index:25;"><div class="race-progress-fill" id="hud-progress" style="height:100%;"></div></div>
      <div class="arcade-hud-bottom">
        <div class="arcade-hud-panel drift-panel">
          <div class="arcade-hud-label">PLAYER 1 · SPEED</div>
          <div class="drift-score-value" id="hud-speed-p1">0</div>
          <div class="drift-status" id="hud-speed-unit-p1">KM/H</div>
        </div>
        <div class="arcade-hud-panel gear-panel">
          <div class="gear-label">LEADER</div>
          <div class="gear-value" id="hud-leader">—</div>
          <div class="gear-label">VS</div>
        </div>
        <div class="arcade-hud-panel boost-panel">
          <div class="arcade-hud-label">PLAYER 2 · SPEED</div>
          <div class="drift-score-value" id="hud-speed-p2">0</div>
          <div class="drift-status" id="hud-speed-unit-p2">KM/H</div>
        </div>
      </div>
      ${buildMinimapPanelHTML(true)}
      <div id="sudden-death-vignette"></div>
      ${buildPauseOverlayHTML()}`;
    container.appendChild(hud);
    attachMinimapAndPause();
  }

  function showTwoPlayerVSIntro() {
    const container = document.querySelector(".game-container");
    if (!container) return;
    container.querySelector("#twop-vs-intro")?.remove();
    const car1 = CARS[race.p1CarId] || CARS.ae86;
    const car2 = CARS[race.p2CarId] || CARS.s13;
    const modeLine = race.chase
      ? (race.chase.chaser === "p1" ? "CHASE · P1 MUST OVERTAKE" : "CHASE · P2 MUST OVERTAKE")
      : "FIRST TO THE FINISH";
    const intro = document.createElement("div");
    intro.id = "twop-vs-intro";
    intro.innerHTML = `
      <div class="vs-side vs-p1">
        <span class="vs-player-label">PLAYER 1</span>
        <img id="vs-portrait-p1" alt="${car1.shortName}">
        <span class="vs-car-name">${car1.shortName}</span>
      </div>
      <div class="vs-center">
        <div class="vs-badge"><span>VS</span></div>
        <div class="vs-mode">${modeLine}</div>
      </div>
      <div class="vs-side vs-p2">
        <span class="vs-player-label">PLAYER 2</span>
        <img id="vs-portrait-p2" alt="${car2.shortName}">
        <span class="vs-car-name">${car2.shortName}</span>
      </div>`;
    container.appendChild(intro);
    const img1 = intro.querySelector("#vs-portrait-p1");
    const img2 = intro.querySelector("#vs-portrait-p2");
    if (img1) setCarPortrait(img1, car1.model, getCarColor(car1));
    if (img2) setCarPortrait(img2, car2.model, getCarColor(car2));
    setTimeout(() => intro.classList.add("fading"), 1700);
    setTimeout(() => intro.remove(), 2500);
  }

  // ---------------------------------------------------------
  // PAUSE MENU
  // ---------------------------------------------------------

  function openPauseMenu() {
    if (!race.active || race.finished) return;
    race.paused = true;
    race.resumeCountdown = null;
    hudText("pause-power", pausePowerLine());
    if (pauseOverlay) pauseOverlay.style.display = "flex";
    hudText("hud-message", "PAUSED");
  }

  function closePauseMenu() {
    if (pauseOverlay) pauseOverlay.style.display = "none";
  }

  function resumeRace() {
    if (!race.active || race.finished || !race.paused) return;
    closePauseMenu();
    race.resumeCountdown = 3;
    race.resumeCountdownTimer = 1;
    race.paused = true;
    race.lastTime = performance.now();
    race.lastMessage = "";
    race.messageTimer = 0;
    hudText("hud-message", "3");
  }

  function updateActiveHUD() {
    if (race.mode === "2p") updateRaceHUD2P();
    else updateRaceHUD();
  }

  // ---------------------------------------------------------
  // TRACK GENERATION
  // ---------------------------------------------------------

  const TRACK_SETTINGS = {
    akina: { segments: [["S", 55], ["T", 0.52, 80], ["S", 42], ["T", -0.62, 70], ["S", 60], ["T", 0.46, 95], ["S", 38], ["T", -0.58, 75], ["S", 52], ["T", 2.45, 20], ["S", 30], ["T", -0.50, 85], ["S", 58], ["T", 0.60, 72], ["S", 40], ["T", -0.66, 68], ["S", 48], ["T", -2.40, 21], ["S", 36], ["T", 0.54, 88], ["S", 62], ["T", -0.48, 90], ["S", 34], ["T", 0.70, 65], ["S", 56], ["T", 0.44, 100], ["S", 44], ["T", -0.60, 78]] },
    myogi: { segments: [["S", 70], ["T", 0.55, 75], ["S", 45], ["T", -0.50, 85], ["S", 55], ["T", 0.62, 68], ["S", 40], ["T", -0.55, 80], ["S", 65], ["T", 2.50, 20], ["S", 35], ["T", 0.48, 90], ["S", 50], ["T", -0.60, 72], ["S", 42], ["T", -2.45, 21], ["S", 60], ["T", 0.52, 82], ["S", 38], ["T", -0.68, 66], ["S", 58], ["T", 0.45, 95], ["S", 46], ["T", 0.58, 74]] },
    usui: { segments: [["S", 78], ["T", 0.70, 66], ["S", 52], ["T", -0.76, 60], ["S", 66], ["T", 2.60, 17], ["S", 40], ["T", 0.66, 70], ["S", 80], ["T", -0.72, 62], ["S", 44], ["T", 0.80, 56], ["S", 58], ["T", -2.60, 18], ["S", 36], ["T", 0.74, 60], ["S", 70], ["T", -0.70, 68], ["S", 48], ["T", 2.60, 17], ["S", 42], ["T", -0.76, 62], ["S", 64], ["T", 0.68, 72]] },
    akagi: { segments: [["S", 80], ["T", 0.55, 75], ["S", 50], ["T", -0.60, 70], ["S", 65], ["T", 0.50, 85], ["S", 45], ["T", -0.55, 80], ["S", 70], ["T", 2.50, 20], ["S", 40], ["T", 0.60, 75], ["S", 55], ["T", -0.50, 90], ["S", 35], ["T", -2.45, 21], ["S", 60], ["T", 0.55, 78], ["S", 42], ["T", -0.62, 70]] },
    irohazaka: { segments: [["S", 45], ["T", 2.60, 17], ["S", 30], ["T", -2.60, 17], ["S", 40], ["T", 2.55, 18], ["S", 28], ["T", -2.60, 16], ["S", 50], ["T", 0.60, 60], ["S", 35], ["T", -2.60, 18], ["S", 30], ["T", 2.60, 17], ["S", 42], ["T", -0.50, 70], ["S", 32], ["T", 2.55, 18], ["S", 26], ["T", -2.60, 16]] },
    shomaru: { hairpinRadius: 15, straights: [70, 110, 85, 140, 65, 100, 75], sweepRadius: 78, sweepAngles: [0.62, -0.55, 0.48, -0.68], sweepEvery: 2 },
    happogahara: { hairpinRadius: 23, straights: [200, 235, 165, 255, 205, 175, 225], sweepRadius: 115, sweepAngles: [0.50, -0.36, 0.44, -0.40], sweepEvery: 1 },
    tsubaki: { segments: [["S", 95], ["T", 0.55, 85], ["S", 75], ["T", -0.60, 78], ["S", 88], ["T", 2.50, 20], ["S", 42], ["T", 0.50, 92], ["S", 68], ["T", -0.55, 84], ["S", 92], ["T", -2.45, 21], ["S", 55], ["T", 0.62, 76], ["S", 80], ["T", -0.48, 98], ["S", 60], ["T", 0.58, 80], ["S", 70], ["T", -0.65, 72], ["S", 85], ["T", 0.46, 100], ["S", 48], ["T", -0.52, 88]] }
  };

  // How twisty a course is, 0 (flat-out speed course) to ~1.5+ (hairpin city).
  // Sharp turns weigh far more than fast sweepers. Used to rein in AI corner
  // speed on courses like Irohazaka where full-pace AI is unmatchable.
  const TWIST_OVERRIDE = { shomaru: 0.5, happogahara: 0.28 };
  const twistCache = new Map();
  function courseTwistFactor(courseId) {
    if (twistCache.has(courseId)) return twistCache.get(courseId);
    let twist = 0.25;
    const settings = TRACK_SETTINGS[courseId];
    if (TWIST_OVERRIDE[courseId] !== undefined) {
      twist = TWIST_OVERRIDE[courseId];
    } else if (settings?.segments) {
      let weighted = 0;
      let total = 0;
      settings.segments.forEach(seg => {
        const len = seg[0] === "T" ? seg[2] : seg[1];
        const angle = seg[0] === "T" ? Math.abs(seg[1]) : 0;
        weighted += angle * angle * len;
        total += len;
      });
      if (total > 0) twist = weighted / total;
    }
    twistCache.set(courseId, twist);
    return twist;
  }

  function buildTrackPoints(settings, targetLength) {
    const points = [{ x: 0, y: 0, s: 0 }];
    let x = 0;
    let y = 0;
    let heading = 0;

    const forwardVector = angle => ({ x: Math.sin(angle), y: -Math.cos(angle) });
    const rightVector = angle => ({ x: Math.cos(angle), y: Math.sin(angle) });

    function addPoint(px, py) {
      const previous = points[points.length - 1];
      const dx = px - previous.x;
      const dy = py - previous.y;
      const segmentLength = Math.hypot(dx, dy);
      if (segmentLength < 0.001) return;
      points.push({ x: px, y: py, s: previous.s + segmentLength });
    }

    function addStraight(length) {
      const steps = Math.max(1, Math.ceil(length / 2));
      const startX = x;
      const startY = y;
      const forward = forwardVector(heading);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        addPoint(startX + forward.x * length * t, startY + forward.y * length * t);
      }
      x = startX + forward.x * length;
      y = startY + forward.y * length;
    }

    function addTurn(delta, radius) {
      const forward = forwardVector(heading);
      const normal = rightVector(heading);
      const direction = Math.sign(delta) || 1;
      const endHeading = heading + delta;
      const endForward = forwardVector(endHeading);
      const endX = x + direction * radius * (forward.x * Math.sin(delta) + normal.x * (1 - Math.cos(delta)));
      const endY = y + direction * radius * (forward.y * Math.sin(delta) + normal.y * (1 - Math.cos(delta)));
      const handle = 4 / 3 * radius * Math.tan(Math.abs(delta) / 4);
      const p0 = { x, y };
      const p1 = { x: x + forward.x * handle, y: y + forward.y * handle };
      const p3 = { x: endX, y: endY };
      const p2 = { x: endX - endForward.x * handle, y: endY - endForward.y * handle };
      const estimatedLength = radius * Math.abs(delta);
      const steps = Math.max(12, Math.ceil(estimatedLength / 1.5));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const px = u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x;
        const py = u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y;
        addPoint(px, py);
      }
      x = endX;
      y = endY;
      heading = endHeading;
    }

    if (settings.segments) {
      let index = 0;
      while (points[points.length - 1].s < targetLength + 260) {
        const segment = settings.segments[index % settings.segments.length];
        if (segment[0] === "S") addStraight(segment[1]);
        else addTurn(segment[1], segment[2]);
        index++;
      }
      return points;
    }

    let index = 0;
    while (points[points.length - 1].s < targetLength + 220) {
      const straight = settings.straights[index % settings.straights.length];
      addStraight(straight);
      if (index % settings.sweepEvery === 0) {
        const angle = settings.sweepAngles[index % settings.sweepAngles.length];
        addTurn(angle, settings.sweepRadius);
      }
      addStraight(55 + (index % 3) * 20);
      addTurn((index % 2 === 0 ? 1 : -1) * 2.65, settings.hairpinRadius);
      if (index % 3 === 1) addTurn(-0.28, settings.sweepRadius * 0.9);
      index++;
    }
    return points;
  }

  const TRACKS = {};
  Object.keys(COURSES).forEach(id => {
    TRACKS[id] = buildTrackPoints(TRACK_SETTINGS[id] || TRACK_SETTINGS.akina, COURSES[id].length);
  });

  function getTrack(courseId) {
    return TRACKS[courseId] || TRACKS.akina;
  }

  function activeTrack() {
    if (race.mode === "endless" && race.endlessTrack) return race.endlessTrack;
    if (race.mode === "2p" && race.chaseTrack) return race.chaseTrack;
    return getTrack(data.selectedCourse);
  }

  function raceCourseLength() {
    if (race.mode === "2p" && race.chaseTrack && race.chaseLength) return race.chaseLength;
    return currentCourse().length;
  }

  function sampleTrack(distance) {
    const track = activeTrack();
    const s = clamp(distance, 0, track[track.length - 1].s);
    let low = 0;
    let high = track.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (track[mid].s < s) low = mid + 1;
      else high = mid;
    }
    const upperIndex = Math.max(1, low);
    const a = track[upperIndex - 1];
    const b = track[upperIndex];
    const t = clamp((s - a.s) / Math.max(0.001, b.s - a.s), 0, 1);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), tx: dx / length, ty: dy / length };
  }

  function trackRight(point) {
    return { x: -point.ty, y: point.tx };
  }

  function trackPosition(distance, lateral = 0) {
    const point = sampleTrack(distance);
    const right = trackRight(point);
    return {
      x: point.x + right.x * lateral,
      y: point.y + right.y * lateral,
      tx: point.tx,
      ty: point.ty
    };
  }

  function getTrackCurvature(distance) {
    const sampleDistance = 3;
    const before = sampleTrack(Math.max(0, distance - sampleDistance));
    const after = sampleTrack(distance + sampleDistance);
    const cross = before.tx * after.ty - before.ty * after.tx;
    const dot = before.tx * after.tx + before.ty * after.ty;
    return Math.atan2(cross, dot) / (sampleDistance * 2);
  }

  // ---------------------------------------------------------
  // CAMERA
  // ---------------------------------------------------------

  function rotateVector(x, y, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return { x: x * c - y * s, y: x * s + y * c };
  }

  function getCamera() {
    if (race.mode === "2p") {
      const isRight = raceView === "right";
      const dist = isRight ? race.p2.distance : race.distance;
      const lateral = isRight ? race.p2.lateral : race.lateral;
      const heading = isRight ? race.p2.headingOffset : race.headingOffset;
      const position = trackPosition(dist, lateral);
      const forward = rotateVector(position.tx, position.ty, heading);
      const ox = raceView === "left" ? W * 0.25 : raceView === "right" ? W * 0.75 : W / 2;
      return { x: position.x, y: position.y, fx: forward.x, fy: forward.y, rx: -forward.y, ry: forward.x, ox };
    }
    const position = trackPosition(race.distance, race.lateral);
    const forward = rotateVector(position.tx, position.ty, race.headingOffset);
    const right = { x: -forward.y, y: forward.x };
    return { x: position.x, y: position.y, fx: forward.x, fy: forward.y, rx: right.x, ry: right.y, ox: W / 2 };
  }

  function worldToScreen(x, y, camera) {
    const dx = x - camera.x;
    const dy = y - camera.y;
    return {
      x: (camera.ox ?? W / 2) + (dx * camera.rx + dy * camera.ry) * PIXELS_PER_METER,
      y: PLAYER_SCREEN_Y - (dx * camera.fx + dy * camera.fy) * PIXELS_PER_METER
    };
  }

  function viewDistance() {
    return race.mode === "2p" && raceView === "right" ? race.p2.distance : race.distance;
  }

  // ---------------------------------------------------------
  // WEATHER + TIME OF DAY (+ season ambience, mid-race rain)
  // ---------------------------------------------------------

  function chooseWeather() {
    const roll = Math.random();
    if (roll < 0.45) return "clear";
    if (roll < 0.70) return "cloudy";
    if (roll < 0.90) return "rain";
    return "snow";
  }

  function chooseTimeOfDay() {
    const roll = Math.random();
    if (roll < 0.50) return "day";
    if (roll < 0.80) return "dusk";
    return "night";
  }

  function weatherGripMultiplier() {
    return race.weather === "rain" ? 1.06 : 1;
  }

  function weatherBrakeMultiplier() {
    return race.weather === "rain" ? 0.85 : 1;
  }

  function seasonParticleSpec() {
    const season = currentSeason();
    if (season === "spring") return { count: 2, speed: [40, 90], drift: [-30, 10], size: [1.5, 3.2], color: "255,183,197" };
    if (season === "fall") return { count: 2, speed: [55, 120], drift: [-60, -15], size: [2.2, 4.2], color: "214,120,40" };
    if (season === "winter") return { count: 3, speed: [35, 90], drift: [-15, 15], size: [1, 4], color: "255,255,255" };
    return null;
  }

  function updateWeather(dt) {
    const season = seasonParticleSpec();
    const seasonMul = gfxLevel() >= 2 ? 2 : 1;
    if (season) {
      for (let i = 0; i < season.count * seasonMul; i++) {
        race.weatherParticles.push({
          x: random(0, W),
          y: random(-20, 0),
          speed: random(season.speed[0], season.speed[1]),
          drift: random(season.drift[0], season.drift[1]),
          size: random(season.size[0], season.size[1]),
          color: season.color
        });
      }
    }

    const amount = race.weather === "rain" ? 5 : race.weather === "snow" ? 2 : 0;
    for (let i = 0; i < amount; i++) {
      race.weatherParticles.push({
        x: random(0, W),
        y: random(-20, 0),
        speed: race.weather === "rain" ? random(350, 550) : random(35, 90),
        drift: race.weather === "rain" ? random(-70, -30) : random(-15, 15),
        size: race.weather === "rain" ? random(8, 16) : random(1, 4),
        color: null
      });
    }

    if (race.weather === "rain" && gfxLevel() >= 2 && Math.random() < 0.55) {
      race.particles.push({ x: random(W * 0.15, W * 0.85), y: random(H * 0.45, H * 0.95), vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 1, ripple: true, color: "220,235,245" });
    }

    race.weatherParticles.forEach(p => {
      p.x += p.drift * dt;
      p.y += p.speed * dt;
    });
    race.weatherParticles = race.weatherParticles.filter(p => p.y < H + 30);
    if (race.weatherParticles.length > (gfxLevel() >= 2 ? 340 : 220)) {
      race.weatherParticles.splice(0, race.weatherParticles.length - (gfxLevel() >= 2 ? 340 : 220));
    }
  }

  function checkMidRaceWeather() {
    if (race.rainChecked || race.mode === "endless") return;
    const half = currentCourse().length * 0.5;
    if (race.distance < half) return;
    race.rainChecked = true;
    if ((race.weather === "clear" || race.weather === "cloudy") && Math.random() < 0.6) {
      race.weather = "rain";
      race.messageTimer = 2.4;
      race.lastMessage = "RAIN MOVES IN";
    }
  }

  // ---------------------------------------------------------
  // RACE SETUP
  // ---------------------------------------------------------

  function resetCommonRaceState() {
    race.countdown = 3;
    race.countdownTimer = 1;
    race.resumeCountdown = null;
    race.resumeCountdownTimer = 0;
    race.elapsed = 0;
    race.gear = 1;
    race.rpm = 900;
    race.offroadTimer = 0;
    race.railHits = 0;
    race.winner = null;
    race.score = 0;
    race.combo = 1;
    race.boost = 100;
    race.drifting = false;
    race.boosting = false;
    race.shake = 0;
    race.particles = [];
    race.tireMarks = [];
    race.screams = [];
    race.screamCooldown = 0;
    race.weather = chooseWeather();
    race.weatherParticles = [];
    race.rainChecked = false;
    race.timeOfDay = chooseTimeOfDay();
    race.cliffWallSide = 1;
    race.fogBanks = [];
    for (let d = 140; d < currentCourse().length; d += random(110, 190)) {
      race.fogBanks.push({ distance: d, lateral: random(-1.6, 1.6), radius: random(7, 14), alpha: random(0.10, 0.20) });
    }
    race.section = 0;
    race.sectionStart = 0;
    race.sectionTime = 0;
    race.bestSection = null;
    race.lastMessage = "";
    race.messageTimer = 0;
    race.newBadges = [];
    race.stopTimer = 0;
    race.lastMarkDistance = -999;
    race.lastRivalMarkDistance = -999;
    race.lastP2MarkDistance = -999;
    race.lastGear = 1;
    race.cornerSign = null;
    race.manualGear = 1;
    race.playerJumpTimer = 0;
    race.playerJumpCooldown = 0;
    race.traffic = [];
    race.lastTime = performance.now();
    race.keys = Object.create(null);
  }

  function startRace(practice = false, mode = null) {
    if (!courseUnlocked(data.selectedCourse)) {
      alert("Earn more reputation to unlock this course!");
      return;
    }

    race.mode = mode || "single";
    race.practice = race.mode === "single" && practice;
    race.solo = race.practice || race.mode === "timeattack" || race.mode === "drift";
    race.bossRush = !race.practice && race.mode === "single" && data.pendingBossRush === data.selectedRival;
    data.pendingBossRush = null;

    if (
      race.mode === "single" &&
      !race.practice &&
      !currentCourse().opponents.includes(data.selectedRival) &&
      currentRival().course !== data.selectedCourse
    ) {
      data.selectedRival = currentCourse().opponents[0];
    }

    if (race.animationFrame) {
      cancelAnimationFrame(race.animationFrame);
      race.animationFrame = null;
    }

    race.active = true;
    race.paused = false;
    race.finished = false;
    race.distance = 0;
    race.speed = 0;
    race.steering = 0;
    race.headingOffset = 0;
    race.angVel = 0;
    race.lateralVel = 0;
    race.slipAngle = 0;
    race.driftBlend = 0;
    race.smCurv = 0;
    race.radioPicked = false;
    race.radioDone = false;
    race.lateral = -0.9;
    race.rivalDistance = ["takumi", "bunta", "shinji"].includes(data.selectedRival) ? -35 : 0;
    race.rivalSpeed = 0;
    race.rivalLateral = 0.9;
    race.rivalLine = 0.9;
    race.rivalAttackTimer = 0;
    race.rivalAttackCooldown = 5;
    race.rivalJumpTimer = 0;
    race.rivalJumpCooldown = 4;
    race.dialogTimer = 0;
    race.dialogCooldown = 3;
    race.prevGapSign = 0;
    race.startLinePending = null;
    race.ghostSamples = [];
    race.ghostTimer = 0;
    race.endlessTrack = null;

    const ghostKey = data.selectedCourse + ":" + data.selectedCar;
    race.ghost = race.practice || race.mode === "timeattack"
      ? (data.ghosts[ghostKey] || null)
      : null;

    race.p2 = { distance: 0, speed: 0, lateral: 0.9, headingOffset: 0, steering: 0 };

    resetCommonRaceState();

    race.rivalTier = 1;
    if (race.mode === "single" && !race.practice) {
      const rival = currentRival();
      race.startLinePending = rival.dialogue?.start || null;
      if (!rival.secret && hasDefeated(rival.id)) {
        race.rivalTier = tierBadge(rival.id);
      }
      race.intro = hasDefeated(rival.id)
        ? null
        : { text: "VS " + rival.name, pending: true };
    } else {
      race.intro = null;
    }

    data.stats.races++;
    data.stats.km += 0;
    const carTally = data.stats.carRaces;
    carTally[data.selectedCar] = (carTally[data.selectedCar] || 0) + 1;

    showScreen("race-screen");
    createRaceHUD();

    const storyRival = race.mode === "single" && !race.practice ? data.selectedRival : null;
    const storyPending = !!(storyRival && STORY_SCENES[storyRival] && !(data.storySeen && data.storySeen[storyRival]));
    if (storyPending) race.paused = true;

    const rival = currentRival();
    hudText("race-course", currentCourse().name);

    const opponentLabel = race.practice
      ? "PRACTICE RUN"
      : race.mode === "timeattack"
        ? "TIME ATTACK"
        : race.mode === "drift"
          ? "DRIFT TRIAL"
          : race.mode === "endless"
            ? "ENDLESS RUN"
            : rival.name;

    hudText("race-rival", opponentLabel);
    hudText("race-position", "1ST");
    hudText("hud-opponent-name", race.mode === "single" && !race.practice ? rival.name : opponentLabel);
    hudText("hud-message", race.intro ? race.intro.text : "3");

    if ((race.practice || race.mode === "timeattack") && race.ghost) {
      race.messageTimer = 2.5;
      race.lastMessage = "GHOST SET";
    }

    updateRaceHUD();
    drawMiniMap();

    race.animationFrame = requestAnimationFrame(loop);

    if (storyPending) {
      maybePlayStory(storyRival, () => {
        race.paused = false;
        race.lastTime = performance.now();
      });
    }
  }

  function startRace2P(car1Id, car2Id) {
    race.mode = "2p";
    race.practice = false;
    race.solo = false;
    race.p1CarId = CARS[car1Id] ? car1Id : "ae86";
    race.p2CarId = CARS[car2Id] ? car2Id : "s13";

    if (race.animationFrame) {
      cancelAnimationFrame(race.animationFrame);
      race.animationFrame = null;
    }

    race.active = true;
    race.paused = false;
    race.finished = false;
    race.distance = 0;
    race.speed = 0;
    race.steering = 0;
    race.headingOffset = 0;
    race.angVel = 0;
    race.lateralVel = 0;
    race.slipAngle = 0;
    race.driftBlend = 0;
    race.smCurv = 0;
    race.radioPicked = false;
    race.radioDone = false;
    race.lateral = -0.9;
    race.p2 = { distance: 0, speed: 0, lateral: 0.9, headingOffset: 0, steering: 0, angVel: 0, lateralVel: 0, slipAngle: 0, driftBlend: 0, smCurv: 0, slipstream: 0 };
    race.ghost = null;
    race.ghostSamples = [];
    race.ghostSamplesP1 = [];
    race.ghostSamplesP2 = [];
    race.ghostTimer = 0;
    race.cornerSignP2 = null;
    race.topSpeedP1 = 0;
    race.topSpeedP2 = 0;
    race.endlessTrack = null;
    race.intro = null;

    const tpSettings = data.settings.twoPlayer || defaultTwoPlayerSettings();
    race.chase = null;
    race.chaseDecided = false;
    race.chaseTrack = null;
    race.chaseLength = 0;
    if (tpSettings.chase) {
      race.chase = { chaser: tpSettings.chaseChaser === 1 ? "p1" : "p2", head: tpSettings.chaseHead };
      race.chaseLength = currentCourse().length + 2500;
      race.chaseTrack = buildTrackPoints(TRACK_SETTINGS[currentCourse().id] || TRACK_SETTINGS.akina, race.chaseLength);
      if (race.chase.chaser === "p1") race.p2.distance = race.chase.head;
      else race.distance = race.chase.head;
    }

    resetCommonRaceState();
    race.countdownTimer = 2.6;

    data.stats.races++;
    const carTally = data.stats.carRaces;
    carTally[race.p1CarId] = (carTally[race.p1CarId] || 0) + 1;
    carTally[race.p2CarId] = (carTally[race.p2CarId] || 0) + 1;

    showScreen("race-screen");
    createRaceHUD2P();
    showTwoPlayerVSIntro();

    hudText("race-course", currentCourse().name + (race.chase ? " · CHASE" : " · VERSUS"));
    hudText("race-rival", race.chase
      ? (race.chase.chaser === "p1" ? "P1 CHASES · " + race.chase.head + " M" : "P2 CHASES · " + race.chase.head + " M")
      : "2 PLAYER BATTLE");
    hudText("race-position", "—");
    hudText("hud-message", "3");

    updateRaceHUD2P();
    drawMiniMap("left");
    drawMiniMap("right");

    race.animationFrame = requestAnimationFrame(loop);
  }

  function startEndless() {
    race.mode = "endless";
    race.practice = false;
    race.solo = true;

    race.endlessTrack = buildTrackPoints({
      hairpinRadius: 15 + Math.floor(random(0, 9)),
      straights: [60, 95, 75, 120, 55, 88, 70],
      sweepRadius: 70 + random(0, 35),
      sweepAngles: [0.55, -0.5, 0.44, -0.62],
      sweepEvery: 2
    }, 30000);

    if (race.animationFrame) {
      cancelAnimationFrame(race.animationFrame);
      race.animationFrame = null;
    }

    race.active = true;
    race.paused = false;
    race.finished = false;
    race.distance = 0;
    race.speed = 0;
    race.steering = 0;
    race.headingOffset = 0;
    race.angVel = 0;
    race.lateralVel = 0;
    race.slipAngle = 0;
    race.driftBlend = 0;
    race.smCurv = 0;
    race.radioPicked = false;
    race.radioDone = false;
    race.lateral = -0.9;
    race.ghost = null;
    race.ghostSamples = [];
    race.intro = null;

    resetCommonRaceState();

    data.stats.races++;
    const carTally = data.stats.carRaces;
    carTally[data.selectedCar] = (carTally[data.selectedCar] || 0) + 1;

    showScreen("race-screen");
    createRaceHUD();

    hudText("race-course", "ENDLESS DOWNHILL");
    hudText("race-rival", "SOLO · " + currentCar().shortName);
    hudText("race-position", "—");
    hudText("hud-opponent-name", "ENDLESS RUN");
    hudText("hud-message", "3");

    updateRaceHUD();

    race.animationFrame = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------
  // KEYBOARD CONTROLS
  // ---------------------------------------------------------

  window.addEventListener("keydown", event => {
    if (storyPlaying) return;

    if (event.code === "KeyF" && !event.repeat) {
      const tag = (event.target?.tagName || "").toLowerCase();
      if (tag !== "input" && tag !== "textarea" && tag !== "select") {
        toggleFullscreen();
      }
      return;
    }

    if (event.code === "Tab" && (isStretchMode() || isFullscreen())) {
      event.preventDefault();
      if (isStretchMode()) setScreenFill("native");
      if (isFullscreen()) toggleFullscreen();
      return;
    }

    if (event.code === "Escape" && isStretchMode() && (!race.active || race.finished)) {
      event.preventDefault();
      setScreenFill("native");
      return;
    }

    if (event.code === "KeyM" && race.active && !race.finished && !event.repeat) {
      event.preventDefault();
      if (!race.paused) {
        openPauseMenu();
      } else {
        if (race.resumeCountdown !== null) openPauseMenu();
        else resumeRace();
      }
      return;
    }

    if (event.code === "KeyR" && race.active && !race.finished && !event.repeat) {
      event.preventDefault();
      if (race.mode === "2p") startRace2P(race.p1CarId, race.p2CarId);
      else if (race.mode === "endless") startEndless();
      else startRace(race.practice, race.mode !== "single" ? race.mode : null);
      return;
    }

    if (data.settings.transmission === "manual" && race.active && !race.finished && race.mode !== "2p") {
      if (event.code === "KeyE" && !event.repeat) {
        race.manualGear = clamp((race.manualGear || 1) + 1, 1, 6);
        race.keys[event.code] = true;
        return;
      }
      if (event.code === "KeyQ" && !event.repeat) {
        race.manualGear = clamp((race.manualGear || 1) - 1, 1, 6);
        race.keys[event.code] = true;
        return;
      }
    }

    race.keys[event.code] = true;

    if (race.active && (event.ctrlKey || event.altKey || event.metaKey) &&
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight"].includes(event.code)) {
      event.preventDefault();
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"].includes(event.code)) {
      event.preventDefault();
    }
  });

  window.addEventListener("keyup", event => {
    race.keys[event.code] = false;
  });

  window.addEventListener("blur", () => {
    race.keys = Object.create(null);
  });

  // ---------------------------------------------------------
  // PARTICLES
  // ---------------------------------------------------------

  function createDriftParticlesAt(x, y, count = 2) {
    for (let i = 0; i < count; i++) {
      race.particles.push({
        x: x + random(-16, 16),
        y: y + random(8, 25),
        vx: random(-55, 55),
        vy: random(20, 80),
        life: random(0.25, 0.6),
        maxLife: 0.6,
        size: random(3, 7),
        color: "215,215,215"
      });
    }
    pushParticleCap();
  }

  function createDriftParticles(count = 2) {
    createDriftParticlesAt(W / 2, PLAYER_SCREEN_Y + 24, count);
  }

  function createSparks(x, y, count) {
    for (let i = 0; i < count; i++) {
      race.particles.push({
        x: x + random(-6, 6),
        y: y + random(-10, 10),
        vx: random(-160, 160),
        vy: random(-110, 30),
        life: random(0.15, 0.45),
        maxLife: 0.45,
        size: random(2, 4),
        color: "255,190,80"
      });
    }
    pushParticleCap();
  }

  function pushParticleCap() {
    const cap = gfxLevel() >= 2 ? 340 : 190;
    if (race.particles.length > cap) {
      race.particles.splice(0, race.particles.length - cap);
    }
  }

  function spawnDriveEffects(x, y, speedKmh, opts) {
    const level = gfxLevel();
    if (level < 1) return;
    const season = currentSeason();
    const rearY = y + 36;

    if (opts.boosting) {
      for (let i = 0; i < (level >= 2 ? 4 : 2); i++) {
        race.particles.push({ x: x + random(-8, 8), y: rearY + random(0, 6), vx: random(-25, 25), vy: random(90, 160), life: random(0.12, 0.3), maxLife: 0.3, size: random(3, 6), color: "255,150,50" });
      }
    }

    if (opts.offroad) {
      const rgb = season === "winter" ? "235,240,246" : season === "fall" ? "150,116,70" : "168,150,118";
      race.particles.push({ x: x + random(-20, 20), y: rearY, vx: random(-40, 40), vy: random(10, 50), life: random(0.3, 0.6), maxLife: 0.6, size: random(3, 6), color: rgb });
      if (level >= 2) {
        race.particles.push({ x: x + random(-24, 24), y: rearY - 4, vx: random(-55, 55), vy: random(20, 70), life: random(0.35, 0.7), maxLife: 0.7, size: random(3, 7), color: rgb });
      }
    }

    if (season === "winter" && speedKmh > 25) {
      race.particles.push({ x: x + random(-14, 14), y: rearY, vx: random(-60, 60), vy: random(40, 110), life: random(0.2, 0.45), maxLife: 0.45, size: random(2, 5), color: "238,243,248" });
      if (level >= 2 && speedKmh > 60) {
        race.particles.push({ x: x + random(-18, 18), y: rearY - 6, vx: random(-80, 80), vy: random(60, 130), life: random(0.25, 0.5), maxLife: 0.5, size: random(3, 6), color: "244,248,252" });
      }
    } else if (level >= 2 && speedKmh > 35) {
      if (season === "fall" && Math.random() < 0.25) {
        race.particles.push({ x: x + random(-26, 26), y: rearY - 10, vx: random(-70, 70), vy: random(30, 80), life: random(0.4, 0.8), maxLife: 0.8, size: random(2.5, 4.5), color: "206,124,44" });
      } else if (season === "spring" && Math.random() < 0.25) {
        race.particles.push({ x: x + random(-26, 26), y: rearY - 10, vx: random(-60, 60), vy: random(20, 70), life: random(0.5, 0.9), maxLife: 0.9, size: random(2, 4), color: "250,180,200" });
      }
    }

    if (level >= 2 && opts.accel && speedKmh > 20 && Math.random() < 0.7) {
      race.particles.push({ x: x + random(-6, 6), y: rearY + 4, vx: random(-15, 15), vy: random(50, 90), life: random(0.15, 0.35), maxLife: 0.35, size: random(2, 4), color: "120,120,125" });
    }

    pushParticleCap();
  }

  function spawnGearFlames() {
    if (gfxLevel() < 2) return;
    for (let i = 0; i < 3; i++) {
      race.particles.push({ x: W / 2 + random(-8, 8), y: PLAYER_SCREEN_Y + 38, vx: random(-30, 30), vy: random(70, 130), life: random(0.12, 0.28), maxLife: 0.28, size: random(3, 6), color: "255,160,60" });
    }
  }

  function updateParticles(dt) {
    race.screamCooldown = Math.max(0, (race.screamCooldown || 0) - dt);
    race.particles.forEach(p => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    });
    race.particles = race.particles.filter(p => p.life > 0);
    (race.screams || []).forEach(s => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    });
    race.screams = (race.screams || []).filter(s => s.life > 0);
    race.tireMarks.forEach(mark => { mark.alpha -= dt * 0.025; });
    race.tireMarks = race.tireMarks.filter(mark => mark.alpha > 0);
  }

  function drawScreams() {
    if (!race.screams || !race.screams.length) return;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    race.screams.forEach(s => {
      const age = 1 - s.life / s.maxLife;
      const pop = age < 0.16 ? 0.5 + (age / 0.16) * 0.5 : 1;
      const fade = s.life < 0.28 ? s.life / 0.28 : 1;
      ctx.globalAlpha = clamp(fade, 0, 1);
      const chars = s.text.split("");
      const base = 46 * s.scale * pop;
      const sizes = chars.map((ch, i) => base * (0.62 + (i / Math.max(1, chars.length - 1)) * 0.78));
      let cy = s.y;
      const totalH = sizes.reduce((a, sz) => a + sz * 0.72, 0);
      cy -= totalH / 2;
      chars.forEach((ch, i) => {
        const sz = sizes[i];
        ctx.save();
        ctx.translate(
          s.x + (i % 2 ? sz * 0.18 : -sz * 0.14) + Math.sin(i * 2.4 + age * 22) * 4,
          cy + sz * 0.36 + Math.cos(i * 1.9 + age * 18) * 4
        );
        ctx.rotate(s.rot + (i % 2 ? 0.26 : -0.3) + Math.sin(i * 3.3 + age * 14) * 0.09);
        ctx.transform(1, 0, -0.26, 1, 0, 0);
        ctx.font = "900 " + sz + 'px "Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo",sans-serif';
        ctx.lineWidth = sz * 0.32;
        ctx.strokeStyle = "rgba(35,35,40,0.5)";
        ctx.strokeText(ch, sz * 0.05, sz * 0.06);
        ctx.lineWidth = sz * 0.2;
        ctx.strokeStyle = "#0a0a0a";
        ctx.strokeText(ch, 0, 0);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(ch, 0, 0);
        ctx.restore();
        cy += sz * 0.72;
      });
    });
    ctx.restore();
  }

  // ---------------------------------------------------------
  // SCRAPING SPARKS at the contact point between two cars
  // ---------------------------------------------------------

  function spawnContactSparks(distanceA, lateralA, distanceB, lateralB, chance, count) {
    if (Math.random() > chance) return;
    const camera = getCamera();
    const midD = (distanceA + distanceB) / 2;
    const midL = (lateralA + lateralB) / 2;
    const pos = trackPosition(midD, midL);
    const p = worldToScreen(pos.x, pos.y, camera);
    createSparks(p.x, p.y, count);
  }

  // ---------------------------------------------------------
  // COLLISIONS
  // ---------------------------------------------------------

  function updateGuardrailCollision() {
    const railLimit = ROAD_HALF_WIDTH + GUARDRAIL_OFFSET;
    const overshoot = Math.abs(race.lateral) - railLimit;
    if (overshoot <= 0) return;

    race.lateral = Math.sign(race.lateral) * railLimit;
    race.railHits++;

    const impactFactor = clamp(Math.abs(race.headingOffset) * 1.4 + race.speed / 220, 0.15, 1);
    race.speed = Math.max(0, race.speed - 38 * impactFactor);
    race.headingOffset = -Math.sign(race.lateral) * Math.abs(race.headingOffset) * 0.35;
    race.lateralVel *= -0.22;
    race.shake = Math.max(race.shake, 2.4 + impactFactor * 2.5);

    if (Math.random() < 0.65) {
      createSparks(W / 2, PLAYER_SCREEN_Y, gfxLevel() >= 2 ? 7 : 4);
    }
  }

  function updateCarCollision(dt) {
    if (race.practice || race.mode !== "single") return;

    const gap = race.distance - race.rivalDistance;
    const longitudinalOverlap = 5.4;
    const lateralOverlap = 1.45;

    if (Math.abs(gap) > longitudinalOverlap || Math.abs(race.lateral - race.rivalLateral) > lateralOverlap) {
      return;
    }

    const bully = race.bossRush || currentRival()?.id === "shinji";

    // Contact depth — dead-center contact shoves much harder than a scrape.
    const depth = 1 - Math.min(1, Math.abs(race.lateral - race.rivalLateral) / lateralOverlap);
    const sideSign = race.lateral <= race.rivalLateral ? -1 : 1;
    const push = (bully ? 4.4 : 3.2) * (0.55 + 0.45 * depth) * dt;

    // Lateral shove — both cars react, the bully barely flinches.
    race.lateral += sideSign * push;
    race.rivalLateral -= sideSign * push * (bully ? 0.25 : 0.7);
    race.lateral = clamp(race.lateral, -1.6, 1.6);
    race.rivalLateral = clamp(race.rivalLateral, -1.6, 1.6);

    // Real contact kicks the car sideways for a beat, not just position.
    race.lateralVel += sideSign * depth * (bully ? 1.5 : 0.9) * dt * 8;

    // Longitudinal bump — a faster car plowing into the one ahead shoves it
    // forward and pays a little speed for its trouble.
    if (Math.abs(gap) < 3.4 && Math.abs(race.rivalSpeed - race.speed) > 4) {
      const faster = race.rivalSpeed > race.speed;
      const bump = Math.min(12, Math.abs(race.rivalSpeed - race.speed) * 0.3) * dt;
      if (faster) {
        race.rivalSpeed -= bump * (bully ? 0.4 : 1);
        race.speed += bump * 0.55;
      } else {
        race.speed -= bump;
        race.rivalSpeed += bump * (bully ? 0.25 : 0.55);
      }
    }

    race.shake = Math.max(race.shake, 1.4 + depth * 1.2);

    spawnContactSparks(race.distance, race.lateral, race.rivalDistance, race.rivalLateral, 0.55, 2);
  }

  function collideTwoPlayers(dt) {
    const contactMode = twopSetting("collisions");
    if (contactMode === "none") return;

    const gap = race.distance - race.p2.distance;
    if (Math.abs(gap) > 5.4) return;
    if (Math.abs(race.lateral - race.p2.lateral) > 1.45) return;

    if (contactMode === "clean") {
      race.speed = Math.max(0, race.speed - 7 * dt);
      race.p2.speed = Math.max(0, race.p2.speed - 7 * dt);
      race.shake = Math.max(race.shake, 0.7);
      spawnContactSparks(race.distance, race.lateral, race.p2.distance, race.p2.lateral, 0.3, 1);
      return;
    }

    const depth = 1 - Math.min(1, Math.abs(race.lateral - race.p2.lateral) / 1.45);
    const sideSign = race.lateral <= race.p2.lateral ? -1 : 1;
    const push = 3.2 * (0.55 + 0.45 * depth) * dt;
    if (race.lateral <= race.p2.lateral) {
      race.lateral -= push;
      race.p2.lateral += push;
    } else {
      race.lateral += push;
      race.p2.lateral -= push;
    }
    race.lateralVel += sideSign * depth * 0.9 * dt * 8;

    if (gap < 0) {
      race.speed = Math.max(0, race.speed - 16 * dt);
    } else {
      race.p2.speed = Math.max(0, race.p2.speed - 16 * dt);
    }

    race.shake = Math.max(race.shake, 1.4);

    spawnContactSparks(race.distance, race.lateral, race.p2.distance, race.p2.lateral, 0.55, 2);
  }

  // ---------------------------------------------------------
  // PLAYER DRIVING PHYSICS (SINGLE PLAYER)
  // Original feel preserved — upgrades now hit real numbers.
  // ---------------------------------------------------------

  function pickTrafficCar() {
    const pool = ["ae85", "eg6", "s13", "celica", "ek9", "sw20"];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function updateTraffic(dt) {
    if (!data.settings.traffic || race.mode === "2p") return;
    if (race.mode !== "endless" && !race.practice) return;

    const last = race.traffic[race.traffic.length - 1];
    if (!last || last.distance < race.distance + 340) {
      race.traffic.push({
        distance: (last ? last.distance : race.distance + 170) + random(150, 280),
        lateral: random(-1.3, 1.3),
        speed: random(55, 85),
        carId: pickTrafficCar()
      });
      if (race.traffic.length > 9) race.traffic.shift();
    }

    race.traffic.forEach(tv => {
      tv.distance += tv.speed * KMH_TO_MPS * dt;
    });
    race.traffic = race.traffic.filter(tv =>
      tv.distance > race.distance - 130 && tv.distance < race.distance + 2800
    );

    race.traffic.forEach(tv => {
      const gapD = tv.distance - race.distance;
      if (
        Math.abs(gapD) < 5.5 &&
        Math.abs(tv.lateral - race.lateral) < 1.15 &&
        (race.playerJumpTimer || 0) <= 0
      ) {
        race.speed = Math.max(0, race.speed * (gapD > 0 ? 0.5 : 0.75));
        race.lateral += Math.sign(race.lateral - tv.lateral || 1) * 0.5;
        race.shake = Math.max(race.shake, 2.5);
        race.combo = 1;
        createSparks(W / 2, PLAYER_SCREEN_Y - 18, 8);
        tv.distance += 7;
      }
    });
  }

  function updateDriving(dt) {
    if (race.mode === "2p") {
      updateDriving2P(dt);
      return;
    }

    const car = currentCar();
    const up = upgradesFor(data.selectedCar);

    const engineAccelBonus = up.engine * 0.02 + up.weight * 0.012 + up.gearbox * 0.006;
    const engineSpeedBonus = up.engine * 0.006 + up.turbo * 0.010 + up.gearbox * 0.004;
    const turboAccelBonus = up.turbo * 0.012;
    const handlingBonus = up.handling * 0.08 + up.weight * 0.05;
    const tireBonus = up.tires * 0.08;
    const brakePower = 105 * (1 + up.brakes * 0.10) * weatherBrakeMultiplier();

    const maxSpeed = car.speed * (1 + engineSpeedBonus);
    const acceleration = car.acceleration * (1 + engineAccelBonus + turboAccelBonus);

    const accelerating = race.keys.KeyW || race.keys.ArrowUp;
    const braking = race.keys.KeyS || race.keys.ArrowDown;
    const left = race.keys.KeyA || race.keys.ArrowLeft;
    const right = race.keys.KeyD || race.keys.ArrowRight;
    const driftKey = race.keys.Space;
    const boostKey = race.keys.ShiftLeft || race.keys.ShiftRight;
    const hasTurbo = !!(car.stockTurbo || up.turbo > 0);
    const steeringInput = (right ? 1 : 0) - (left ? 1 : 0);

    if (accelerating) {
      const speedRatio = race.speed / Math.max(1, maxSpeed);
      const accelCurve = Math.max(0.16, 1 - speedRatio * speedRatio * 0.9);
      race.speed += acceleration * 0.56 * accelCurve * dt;
    } else {
      race.speed -= 8 * dt;
    }

    if (braking) {
      race.speed -= brakePower * dt;
    }

    race.boosting = boostKey && race.boost > 0 && hasTurbo;

    let effectiveMax = maxSpeed;
    if (race.boosting) {
      race.speed += 48 * dt;
      race.boost = Math.max(0, race.boost - 27 * dt);
      effectiveMax += 24;
    }

    race.speed = clamp(race.speed, 0, effectiveMax);
    race.effectiveMax = effectiveMax;

    if (data.settings.transmission === "manual") {
      const gearCaps = [0, 0.17, 0.31, 0.47, 0.65, 0.84, 1.05];
      const gearCap = gearCaps[race.manualGear || 1] * effectiveMax;
      if (race.speed > gearCap) {
        race.speed = Math.max(gearCap, race.speed - 30 * dt);
      }
    }

    // ---- ON-ICE DRIFT PHYSICS (Initial D: Drift Stage feel) ----
    // Tuning constants — tweak these to change the slipperiness:
    //   ICE_LATERAL_RETENTION — how much sideways momentum survives each
    //     frame (0.955 = current; higher = icier; scale: 1/60s frame).
    //   STEER_ANGULAR_ACCEL — how fast the nose builds rotation speed.
    //   THRUST_PULL_FACTOR — how strongly throttle pulls the car toward
    //     where the nose points (counter-steer "pull" through hairpins).
    //   CURVATURE_SLIDE_SCALE — how hard corners bend the car's nose
    //     away from where you're pointing (understeer push outward).
    const ICE_LATERAL_RETENTION = 0.955;
    const STEER_ANGULAR_ACCEL = 10.5;
    const THRUST_PULL_FACTOR = 0.95;
    const CURVATURE_SLIDE_SCALE = 1.0;

    if (race.angVel === undefined) race.angVel = 0;
    if (race.lateralVel === undefined) race.lateralVel = 0;
    if (race.slipAngle === undefined) race.slipAngle = 0;

    const baseHandling = (car.handling || 80) / 95;
    const steerResponse = (5.8 + handlingBonus * 1.5) * (0.92 + 0.16 * baseHandling);
    race.steering = lerp(race.steering, steeringInput, clamp(dt * (steeringInput !== 0 ? steerResponse : 3.6), 0, 1));

    const speedMps = race.speed * KMH_TO_MPS;
    const curvature = getTrackCurvature(race.distance);
    const turnRate = (1.02 + (Math.min(race.speed, 145) / 145) * 1.32 + (Math.max(0, race.speed - 145) / 145) * 0.30) * (1 + handlingBonus * 0.12) * (race.boosting ? 0.92 : 1);

    race.playerJumpTimer = Math.max(0, (race.playerJumpTimer || 0) - dt);
    race.playerJumpCooldown = Math.max(0, (race.playerJumpCooldown || 0) - dt);

    race.smCurv = lerp(race.smCurv || 0, curvature, clamp(dt * 10, 0, 1));

    const airborne = race.playerJumpTimer > 0;
    if (!airborne) {
      const targetAngRate = race.steering * turnRate - race.smCurv * speedMps * CURVATURE_SLIDE_SCALE;
      race.angVel = lerp(race.angVel, targetAngRate, clamp(STEER_ANGULAR_ACCEL * dt, 0, 1));

      if (driftKey && race.speed > 35) {
        race.angVel += race.steering * (6 + car.drift * 0.065) * dt;
      }

      race.headingOffset += race.angVel * dt;

      const alignmentStrength = driftKey ? 0.55 : 1.05 - 0.5 * (race.driftBlend || 0) + Math.min(0.6, 1.2 * Math.max(0, Math.abs(race.slipAngle || 0) - 0.35));
      race.headingOffset *= Math.exp(-alignmentStrength * dt);
      race.headingOffset = clamp(race.headingOffset, -1.15, 1.15);
    } else {
      race.angVel *= Math.exp(-1.6 * dt);
      race.headingOffset *= Math.exp(-0.9 * dt);
    }

    const travelAngle = Math.atan2(race.lateralVel, Math.max(6, speedMps));
    race.slipAngle = race.headingOffset - travelAngle;
    const wantDrift = !airborne && race.speed > 30 && (driftKey || Math.abs(race.slipAngle) > 0.26);
    race.driftBlend = clamp((race.driftBlend || 0) + (wantDrift ? 1 : -1) * dt * 4, 0, 1);
    race.drifting = !airborne && (driftKey || race.driftBlend > 0.5);

    if (
      currentCourse().id === "irohazaka" &&
      !airborne &&
      race.playerJumpCooldown <= 0 &&
      race.speed > 105 &&
      Math.abs(getTrackCurvature(race.distance + 8)) > 0.042
    ) {
      race.playerJumpTimer = 0.6;
      race.playerJumpCooldown = 6;
      race.distance += 10;
      race.shake = Math.max(race.shake, 2.2);
      race.messageTimer = 1.2;
      race.lastMessage = "JUMP!";
      data.stats.jumps = (data.stats.jumps || 0) + 1;
    }

    if (race.playerJumpTimer <= 0) {
      const gripMultiplier = (1 + handlingBonus * 0.18 + tireBonus * 0.15) * (1 + (CARS[data.selectedCar]?.perk?.grip || 0)) * weatherGripMultiplier();
      const driftStatFactor = 1 - car.drift / 260;
      let gripResponse = 3.4 * (0.9 + 0.2 * baseHandling) * (1 + handlingBonus * 0.55 + tireBonus * 0.4) * weatherGripMultiplier() * driftStatFactor;
      gripResponse *= 1 - 0.68 * (race.driftBlend || 0);
      if (driftKey) gripResponse *= 0.32;
      if (race.speed > 120) gripResponse *= 0.85;
      if (race.boosting) gripResponse *= 0.85;

      const lateralGrip = 0.74 + 0.26 * (race.driftBlend || 0);
      const noseLateral = speedMps * Math.sin(race.headingOffset) * gripMultiplier * lateralGrip;
      race.lateralVel += (noseLateral - race.lateralVel) * clamp(gripResponse * dt, 0, 1);

      let thrustAccel = 0;
      if (accelerating) {
        const speedRatio = race.speed / Math.max(1, maxSpeed);
        thrustAccel += acceleration * 0.56 * Math.max(0.16, 1 - speedRatio * speedRatio * 0.9);
      }
      if (race.boosting) thrustAccel += 48;
      if (thrustAccel > 0) {
        race.lateralVel += thrustAccel * KMH_TO_MPS * Math.sin(race.headingOffset) * THRUST_PULL_FACTOR * dt;
      }

      const iceDamp = -Math.log(ICE_LATERAL_RETENTION) * 60;
      race.lateralVel *= Math.exp(-iceDamp * dt);

      race.lateralVel += -race.lateral * 0.04 * dt;

      if (race.speed < 25) {
        race.lateralVel *= Math.exp(-3.5 * dt);
        race.lateralVel += -race.lateral * 0.25 * dt;
      }

      race.lateral += race.lateralVel * dt;
    }

    const roadEdge = ROAD_HALF_WIDTH - 0.55;
    const offroadDepth = Math.max(0, Math.abs(race.lateral) - roadEdge);

    if (offroadDepth > 0) {
      race.offroadTimer += dt;
      const dirtDrag = 6 + offroadDepth * 2;
      if (race.speed > 0) {
        race.speed = Math.max(0, race.speed - dirtDrag * dt);
      }
      if (race.offroadTimer > 1.0 && race.speed < 16 && !braking) {
        race.speed = lerp(race.speed, 24, clamp(dt * 1.4, 0, 1));
      }
      race.shake = Math.max(race.shake, 1.5);
    } else {
      race.offroadTimer = 0;
    }

    updateGuardrailCollision();
    updateCarCollision(dt);
    updateTraffic(dt);

    if (currentSeason() === "winter" && race.speed > 8 && gfxLevel() >= 1 && race.distance - race.lastMarkDistance > 1.4) {
      race.lastMarkDistance = race.distance;
      race.tireMarks.push({ distance: race.distance, lateral: race.lateral, alpha: 0.5 });
      if (race.tireMarks.length > 380) race.tireMarks.shift();
    }

    spawnDriveEffects(W / 2, PLAYER_SCREEN_Y, race.speed, {
      boosting: race.boosting,
      offroad: race.offroadTimer > 0,
      accel: !!(race.keys.KeyW || race.keys.ArrowUp)
    });

    if (gfxLevel() >= 2 && race.speed > 30 && race.rpm > 7300 && Math.random() < 0.06) {
      race.particles.push({ x: W / 2 + random(-6, 6), y: PLAYER_SCREEN_Y + 40, vx: random(-20, 20), vy: random(60, 110), life: 0.15, maxLife: 0.15, size: random(3, 6), color: "255,200,90" });
      pushParticleCap();
    }

    if (race.drifting) {
      const driftPoints = race.speed * dt * 1.6 * race.combo * (1 + car.drift / 150);
      race.score += driftPoints;
      race.combo = Math.min(8, race.combo + dt * 0.35);
      race.boost = Math.min(100, race.boost + dt * 3.5);
      race.shake = Math.max(race.shake, 1.1);
      createDriftParticles(gfxLevel() >= 2 ? 6 : 2);

      if (race.screamCooldown <= 0 && Math.abs(race.smCurv || 0) > 0.034 && race.speed > 45) {
        race.screams.push({
          text: "\u30AE\u30E3\u30A1\u30A1\u30A1",
          x: W * 0.8 + random(-18, 18),
          y: H * 0.26 + random(-16, 16),
          vx: random(-14, 6),
          vy: random(-22, -6),
          life: 1.0,
          maxLife: 1.0,
          rot: random(-0.08, 0.08),
          scale: random(0.95, 1.2)
        });
        race.screamCooldown = 1.1 + Math.random() * 0.5;
      }

      if (Math.random() < 0.3) {
        race.tireMarks.push({ distance: race.distance, lateral: race.lateral, alpha: 0.7 });
        if (race.tireMarks.length > 380) race.tireMarks.shift();
      }
    } else {
      race.combo = Math.max(1, race.combo - dt * 1.2);
    }

    const previousPlayerDistance = race.distance;
    const previousRivalDistance = race.rivalDistance;
    const forwardFactor = Math.max(0.35, Math.cos(race.headingOffset));

    race.distance += race.speed * KMH_TO_MPS * forwardFactor * dt;
    race.elapsed += dt;

    if (race.mode !== "endless") {
      updateSectionTimes();
      checkMidRaceWeather();
    } else {
      if (race.speed < 2) race.stopTimer += dt;
      else race.stopTimer = 0;
      if (race.stopTimer > 4) {
        finishEndless();
        return;
      }
    }

    if (race.practice || race.mode === "timeattack") {
      race.ghostTimer += dt;
      while (race.ghostTimer >= GHOST_INTERVAL) {
        race.ghostTimer -= GHOST_INTERVAL;
        race.ghostSamples.push({ d: race.distance, l: race.lateral, h: race.headingOffset });
      }
    }

    if (race.mode === "single" && !race.practice) {
      updateRival(dt);
      const rivalDrifting = (race.rivalDriftBlend || 0) > 0.5 && race.rivalSpeed > 30;
      if (race.rivalSpeed > 8 && gfxLevel() >= 1 && race.rivalDistance - race.lastRivalMarkDistance > 1.6) {
        race.lastRivalMarkDistance = race.rivalDistance;
        if (currentSeason() === "winter" || rivalDrifting) {
          race.tireMarks.push({ distance: race.rivalDistance, lateral: race.rivalLateral, alpha: rivalDrifting ? 0.7 : 0.4 });
          if (race.tireMarks.length > 380) race.tireMarks.shift();
        }
      }
      if (rivalDrifting && gfxLevel() >= 2) {
        const rivalPos = trackPosition(race.rivalDistance, race.rivalLateral);
        const rivalScreen = worldToScreen(rivalPos.x, rivalPos.y, getCamera());
        if (rivalScreen.x > -60 && rivalScreen.x < W + 60 && rivalScreen.y > -60 && rivalScreen.y < H + 60) {
          createDriftParticlesAt(rivalScreen.x, rivalScreen.y + 24, 2);
        }
      }
      updateRivalDialogue(dt, race.distance - race.rivalDistance);
    }

    updateWeather(dt);
    updateParticles(dt);
    updateCamera(dt);
    updateRaceHUD();

    if (race.mode === "endless") return;

    const finishDistance = currentCourse().length;
    const playerCrossed = race.distance >= finishDistance;
    const rivalCrossed = race.mode === "single" && !race.practice && race.rivalDistance >= finishDistance;

    if (playerCrossed || rivalCrossed) {
      if (race.mode !== "single" || race.practice) {
        race.winner = "player";
        race.distance = finishDistance;
      } else {
        let playerFinishFraction = Infinity;
        let rivalFinishFraction = Infinity;
        if (playerCrossed) {
          playerFinishFraction = (finishDistance - previousPlayerDistance) / Math.max(0.001, race.distance - previousPlayerDistance);
        }
        if (rivalCrossed) {
          rivalFinishFraction = (finishDistance - previousRivalDistance) / Math.max(0.001, race.rivalDistance - previousRivalDistance);
        }
        race.winner = playerFinishFraction <= rivalFinishFraction ? "player" : "rival";
        race.distance = Math.min(race.distance, finishDistance);
        race.rivalDistance = Math.min(race.rivalDistance, finishDistance);
      }
      finishRace();
    }
  }

  // ---------------------------------------------------------
  // TWO PLAYER DRIVING
  // ---------------------------------------------------------

  function stepTwoPlayerCar(s, car, input, dt, gripMod, brakeMod, sparkX) {
    const maxSpeed = car.speed;
    const acceleration = car.acceleration;

    if (input.accel) {
      const speedRatio = s.speed / Math.max(1, maxSpeed);
      const accelCurve = Math.max(0.16, 1 - speedRatio * speedRatio * 0.9);
      s.speed += acceleration * 0.6 * accelCurve * dt;
    } else {
      s.speed -= 8 * dt;
    }

    if (input.brake) s.speed -= 105 * brakeMod * dt;

    const driftKey = !!input.drift && s.speed > 30;
    if (input.drift && !driftKey) s.speed = Math.max(0, s.speed - 16 * dt);

    s.speed = clamp(s.speed, 0, maxSpeed);

    const steeringInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    s.steering = lerp(s.steering, steeringInput, clamp(dt * (driftKey ? 7.5 : 5.8), 0, 1));

    const speedMps = s.speed * KMH_TO_MPS;
    const curvature = getTrackCurvature(s.distance);
    const turnRate = 1.05 + (s.speed / 145) * 1.35;

    if (s.angVel === undefined) s.angVel = 0;
    if (s.lateralVel === undefined) s.lateralVel = 0;
    if (s.slipAngle === undefined) s.slipAngle = 0;

    s.smCurv = lerp(s.smCurv || 0, curvature, clamp(dt * 10, 0, 1));
    const targetAngRate = s.steering * turnRate - s.smCurv * speedMps;
    s.angVel = lerp(s.angVel, targetAngRate, clamp(10.5 * dt, 0, 1));
    if (driftKey) s.angVel += s.steering * (6 + car.drift * 0.065) * dt;

    s.headingOffset += s.angVel * dt;
    const alignmentStrength = driftKey
      ? 0.55
      : 1.05 - 0.5 * (s.driftBlend || 0) + Math.min(0.6, 1.2 * Math.max(0, Math.abs(s.slipAngle) - 0.35));
    s.headingOffset *= Math.exp(-alignmentStrength * dt);
    s.headingOffset = clamp(s.headingOffset, -1.15, 1.15);

    const travelAngle = Math.atan2(s.lateralVel, Math.max(6, speedMps));
    s.slipAngle = s.headingOffset - travelAngle;
    const wantDrift = s.speed > 25 && (driftKey || Math.abs(s.slipAngle) > 0.26);
    s.driftBlend = clamp((s.driftBlend || 0) + (wantDrift ? 1 : -1) * dt * 4, 0, 1);
    s.drifting = driftKey || s.driftBlend > 0.5;

    const lateralGrip = 0.76 * gripMod * (1 + 0.26 * (s.driftBlend || 0));
    let gripResponse = 3.4;
    gripResponse *= 1 - 0.68 * (s.driftBlend || 0);
    if (driftKey) gripResponse *= 0.32;
    if (s.speed > 120) gripResponse *= 0.85;
    const noseLateral = speedMps * Math.sin(s.headingOffset) * lateralGrip;
    s.lateralVel += (noseLateral - s.lateralVel) * clamp(gripResponse * dt, 0, 1);

    const iceDamp = -Math.log(0.955) * 60;
    s.lateralVel *= Math.exp(-iceDamp * dt);
    s.lateralVel += -s.lateral * 0.04 * dt;

    if (s.speed < 25) {
      s.lateralVel *= Math.exp(-3.5 * dt);
      s.lateralVel += -s.lateral * 0.25 * dt;
    }

    s.lateral += s.lateralVel * dt;

    if (!steeringInput) {
      const centering = clamp(-s.lateral * 0.12, -0.65, 0.65);
      s.lateral += centering * dt;
    }

    const roadEdge = ROAD_HALF_WIDTH - 0.55;
    const offroadDepth = Math.max(0, Math.abs(s.lateral) - roadEdge);
    if (offroadDepth > 0) {
      s.speed = Math.max(0, s.speed - (6 + offroadDepth * 2) * dt);
      race.shake = Math.max(race.shake, 1.2);
    }

    const railLimit = ROAD_HALF_WIDTH + GUARDRAIL_OFFSET;
    if (Math.abs(s.lateral) > railLimit) {
      s.lateral = Math.sign(s.lateral) * railLimit;
      const impactFactor = clamp(Math.abs(s.headingOffset) * 1.4 + s.speed / 220, 0.15, 1);
      s.speed = Math.max(0, s.speed - 38 * impactFactor);
      s.headingOffset = -Math.sign(s.lateral) * Math.abs(s.headingOffset) * 0.35;
      race.shake = Math.max(race.shake, 2.2);
      if (Math.random() < 0.5) createSparks(sparkX ?? W / 2, PLAYER_SCREEN_Y, gfxLevel() >= 2 ? 5 : 3);
    }

    const forwardFactor = Math.max(0.35, Math.cos(s.headingOffset));
    s.distance += s.speed * KMH_TO_MPS * forwardFactor * dt;
  }

  function updateDriving2P(dt) {
    const car1 = CARS[race.p1CarId] || currentCar();
    const car2 = CARS[race.p2CarId] || CARS.s13;
    const gripMod = weatherGripMultiplier();
    const brakeMod = weatherBrakeMultiplier();

    const d1prev = race.distance;
    const d2prev = race.p2.distance;

    stepTwoPlayerCar(race, car1, {
      accel: race.keys.KeyW,
      brake: race.keys.KeyS,
      left: race.keys.KeyA,
      right: race.keys.KeyD,
      drift: !!race.keys.Space
    }, dt, gripMod, brakeMod, W * 0.25);

    stepTwoPlayerCar(race.p2, car2, {
      accel: race.keys.ArrowUp,
      brake: race.keys.ArrowDown,
      left: race.keys.ArrowLeft,
      right: race.keys.ArrowRight,
      drift: !!(race.keys.ShiftRight || race.keys.ShiftLeft)
    }, dt, gripMod, brakeMod, W * 0.75);

    race.topSpeedP1 = Math.max(race.topSpeedP1 || 0, race.speed);
    race.topSpeedP2 = Math.max(race.topSpeedP2 || 0, race.p2.speed);

    applySlipstream(race, race.p2, dt);
    applySlipstream(race.p2, race, dt);
    updateCornerSign();

    if (race.chase) {
      const chaserS = race.chase.chaser === "p1" ? race : race.p2;
      const leaderS = race.chase.chaser === "p1" ? race.p2 : race;
      const chaserMax = race.chase.chaser === "p1" ? car1.speed : car2.speed;
      const behind = leaderS.distance - chaserS.distance;
      if (behind > 80 && chaserS.speed > 10) {
        chaserS.speed = Math.min(chaserMax, chaserS.speed + 2.5 * dt);
      }
    }

    collideTwoPlayers(dt);

    if ((race.driftBlend || 0) > 0.5 && race.speed > 35 && gfxLevel() >= 1) {
      race.tireMarks.push({ distance: race.distance, lateral: race.lateral, alpha: 0.65 });
      if (race.tireMarks.length > 380) race.tireMarks.shift();
    }
    if ((race.p2.driftBlend || 0) > 0.5 && race.p2.speed > 35 && gfxLevel() >= 1) {
      race.tireMarks.push({ distance: race.p2.distance, lateral: race.p2.lateral, alpha: 0.65 });
      if (race.tireMarks.length > 380) race.tireMarks.shift();
    }

    if (currentSeason() === "winter" && gfxLevel() >= 1) {
      if (race.distance - race.lastMarkDistance > 1.4) {
        race.lastMarkDistance = race.distance;
        race.tireMarks.push({ distance: race.distance, lateral: race.lateral, alpha: 0.5 });
      }
      if (race.p2.distance - race.lastP2MarkDistance > 1.4) {
        race.lastP2MarkDistance = race.p2.distance;
        race.tireMarks.push({ distance: race.p2.distance, lateral: race.p2.lateral, alpha: 0.5 });
      }
      if (race.tireMarks.length > 380) race.tireMarks.splice(0, race.tireMarks.length - 380);
    }

    race.ghostTimer += dt;
    while (race.ghostTimer >= GHOST_INTERVAL) {
      race.ghostTimer -= GHOST_INTERVAL;
      race.ghostSamplesP1.push({ d: race.distance, l: race.lateral, h: race.headingOffset });
      race.ghostSamplesP2.push({ d: race.p2.distance, l: race.p2.lateral, h: race.p2.headingOffset });
    }

    raceView = "left";
    const camFx1 = getCamera();
    const fxPos1 = trackPosition(race.distance, race.lateral);
    const fxS1 = worldToScreen(fxPos1.x, fxPos1.y, camFx1);
    spawnDriveEffects(fxS1.x, fxS1.y, race.speed, {
      boosting: false,
      offroad: Math.abs(race.lateral) > ROAD_HALF_WIDTH - 0.55,
      accel: !!race.keys.KeyW
    });
    raceView = "right";
    const camFx2 = getCamera();
    const fxPos2 = trackPosition(race.p2.distance, race.p2.lateral);
    const fxS2 = worldToScreen(fxPos2.x, fxPos2.y, camFx2);
    spawnDriveEffects(fxS2.x, fxS2.y, race.p2.speed, {
      boosting: false,
      offroad: Math.abs(race.p2.lateral) > ROAD_HALF_WIDTH - 0.55,
      accel: !!race.keys.ArrowUp
    });
    raceView = "full";

    race.elapsed += dt;
    updateSectionTimes();
    checkMidRaceWeather();

    updateWeather(dt);
    updateParticles(dt);
    updateCamera(dt);
    updateRaceHUD2P();

    const finishDistance = raceCourseLength();
    const p1Crossed = race.distance >= finishDistance;
    const p2Crossed = race.p2.distance >= finishDistance;

    if (race.chase && !race.chaseDecided) {
      const chaserDist = race.chase.chaser === "p1" ? race.distance : race.p2.distance;
      const leaderDist = race.chase.chaser === "p1" ? race.p2.distance : race.distance;
      if (chaserDist > leaderDist + 0.5) {
        race.chaseDecided = true;
        race.winner = race.chase.chaser;
        finishRace();
        return;
      }
    }

    if (p1Crossed || p2Crossed) {
      let winner;
      if (p1Crossed && p2Crossed) winner = d1prev >= d2prev ? "p1" : "p2";
      else winner = p1Crossed ? "p1" : "p2";

      race.distance = Math.min(race.distance, finishDistance);
      race.p2.distance = Math.min(race.p2.distance, finishDistance);
      race.winner = winner;
      finishRace();
    }
  }

  function applySlipstream(leaderS, chaserS, dt) {
    chaserS.slipstream = 0;
    const g = leaderS.distance - chaserS.distance;
    if (g <= 2 || g >= 16) return;
    if (chaserS.speed < 40) return;
    const latDiff = Math.abs(leaderS.lateral - chaserS.lateral);
    if (latDiff >= 1.0) return;
    const closeness = 1 - (g - 2) / 14;
    const lineBonus = 1 - latDiff;
    const strength = closeness * (0.5 + 0.5 * lineBonus);
    const cap = leaderS.speed + 3;
    if (chaserS.speed < cap) {
      chaserS.speed = Math.min(cap, chaserS.speed + (4 + 5 * strength) * dt);
      chaserS.slipstream = 0.4 + 0.6 * strength;
    }
  }

  // ---------------------------------------------------------
  // RIVAL DIALOGUE (with season chatter)
  // ---------------------------------------------------------

  function sayRival(text, duration = 2.8) {
    if (!text) return;
    race.dialogTimer = duration;
    hudText("hud-rival-dialogue", `“${text}” — ${currentRival().name}`);
  }

  function pickLine(list) {
    return list ? list[Math.floor(Math.random() * list.length)] : null;
  }

  function updateRivalDialogue(dt, gap) {
    const rival = currentRival();
    const pack = rival.dialogue || {};

    if (race.dialogTimer > 0) {
      race.dialogTimer -= dt;
      if (race.dialogTimer <= 0) hudText("hud-rival-dialogue", "");
    }

    const sign = Math.sign(gap);

    if (race.prevGapSign !== 0 && sign !== 0 && sign !== race.prevGapSign && race.dialogTimer <= 0) {
      if (sign < 0 && pack.overtake) sayRival(pack.overtake);
      else if (sign > 0 && pack.overtaken) sayRival(pack.overtaken);
      race.prevGapSign = sign;
      race.dialogCooldown = random(6, 10);
      return;
    }

    race.prevGapSign = sign;
    if (race.dialogTimer > 0) return;

    race.dialogCooldown -= dt;
    if (race.dialogCooldown > 0) return;

    let line = null;

    if (gap < -45 && pack.taunt?.length) {
      line = pickLine(pack.taunt);
    } else if (gap > 70 && pack.pressed?.length) {
      line = pickLine(pack.pressed);
    } else if (Math.random() < 0.22) {
      line = pickLine(SEASON_LINES[currentSeason()]);
    } else if (race.elapsed > 15 && Math.random() < 0.3) {
      line = pickLine(RIVAL_IDLE);
    }

    if (line) {
      sayRival(line);
      race.dialogCooldown = random(6, 10);
    } else {
      race.dialogCooldown = 3;
    }
  }

  // ---------------------------------------------------------
  // OPPONENT AI — personalities + rematch tiers + NG+
  // ---------------------------------------------------------

  function updateRival(dt) {
    const rival = currentRival();
    const style = rival.style || {};
    const tier = race.rivalTier;
    const tierSpeed = 1 + (tier - 1) * 0.02;
    const tierSkill = (tier - 1) * 4;
    const ngMul = data.ngPlus ? 1.08 : 1;

    const diffSetting = data.settings.difficulty || "normal";
    const diffMul = diffSetting === "easy" ? 0.94 : diffSetting === "hard" ? 1.05 : 1;
    const bossRush = race.bossRush && ["takumi", "bunta", "shinji"].includes(rival.id);
    const apexAce = ["takumi", "bunta", "shinji"].includes(rival.id) || bossRush;
    const playerUp = upgradesFor(data.selectedCar);
    const playerMax = (CARS[data.selectedCar]?.speed || 180) * (1 + playerUp.engine * 0.006 + playerUp.turbo * 0.010 + playerUp.gearbox * 0.004);
    let effSpeed = rival.speed * tierSpeed * ngMul * diffMul;
    if (apexAce) {
      effSpeed = Math.max(effSpeed, playerMax * 0.90 * diffMul);
    } else {
      effSpeed = Math.min(effSpeed, playerMax * 0.85 * diffMul);
    }
    const aggression = clamp((rival.aggression + tierSkill) / 100, 0, 1);
    const cornering = clamp((rival.cornering + tierSkill) / 100, 0, 1);
    const difficulty = rival.difficulty;

    const gap = race.distance - race.rivalDistance;
    const aiGrip = (1.0 + cornering * 0.62) * (style.cornerKing ? 1.13 : 1) * (diffSetting === "easy" ? 0.93 : diffSetting === "hard" ? 1.04 : 1);

    // Smoothed curvature at the rival's own position drives hairpin
    // behavior: clean apex line, no pacing wobble, tail-out drift.
    race.rivalSmCurv = lerp(race.rivalSmCurv || 0, getTrackCurvature(race.rivalDistance), clamp(dt * 8, 0, 1));
    const inHairpin = Math.abs(race.rivalSmCurv) > 0.032;

    // Corner-speed model: for each point ahead, compute the corner speed
    // physics allows there, then back-calculate the speed the rival can
    // carry NOW and still brake down to it in time. Rivals with high
    // cornering carry more speed; late brakers dive in deeper.
    const brakeDecel = style.lateBrake ? 5.8 : 7.6;
    let cornerAllowed = effSpeed;
    for (let d = 4; d <= 90; d += 6) {
      const k = Math.abs(getTrackCurvature(race.rivalDistance + d));
      if (k <= 0.002) continue;
      let cs = Math.sqrt((9.81 * aiGrip) / k) * 3.6 * (1 + cornering * 0.28 + (style.cornerKing ? 0.15 : 0));
      if (k > 0.035) cs *= 1 + cornering * 0.10 + (style.cornerKing ? 0.14 : 0);
      if (style.lateBrake) cs *= 1.06;
      if (style.snowAce && currentSeason() === "winter") cs *= 1.08;
      cs *= diffSetting === "easy" ? 0.94 : diffSetting === "hard" ? 1.03 : 1;
      const vNow = Math.sqrt(Math.pow(cs * KMH_TO_MPS, 2) + 2 * brakeDecel * d) * 3.6;
      cornerAllowed = Math.min(cornerAllowed, vNow);
    }

    // Arcade corner floor — the player can hold the throttle through any
    // corner, so rivals carry speed too instead of braking like a simulator.
    // Better drivers lift less; bosses barely breathe the pedal. On twisty
    // courses (hairpin-heavy like Irohazaka) every rival backs off — full
    // pace there is unmatchable and unfair.
    const twistMul = clamp(1 / (1 + courseTwistFactor(currentCourse().id) * 1.1), 0.6, 1);
    let cornerFloor = (0.68 + cornering * 0.22) * twistMul;
    if (style.perfect) cornerFloor += 0.05;
    if (style.cornerKing) cornerFloor += 0.06;
    // Bosses get NO artificial floor — they brake by the physics model (their
    // grip bonuses keep them the best cornerers, but they actually brake).
    if (!apexAce) {
      cornerAllowed = Math.max(cornerAllowed, effSpeed * Math.min(1.0, cornerFloor));
    }

    const paceJitter = style.perfect ? 0.3 : 1;
    const paceVariation = inHairpin ? 0 : Math.sin(race.elapsed * (0.42 + difficulty * 0.035)) * (1.1 + difficulty * 0.35) * paceJitter;

    let targetSpeed = cornerAllowed;
    targetSpeed += paceVariation;

    if (gap > 20) {
      const catchUp = clamp(gap / 500, 0, 1);
      targetSpeed *= 1 + catchUp * aggression * 0.17;
    }
    if (gap < -180) targetSpeed *= 0.97;
    if (race.elapsed > 20 && gap > 40) {
      targetSpeed *= 1 + Math.min(0.10, (gap - 40) / 800);
    }

    race.rivalAttackCooldown -= dt;
    if (race.rivalAttackCooldown <= 0 && difficulty >= 2 && gap > -100 && Math.abs(gap) < 500) {
      race.rivalAttackTimer = random(1.3, 2.6) + difficulty * 0.18;
      race.rivalAttackCooldown = random(5.5, 9.0) - aggression * 2.5;
    }

    if (race.rivalAttackTimer > 0) {
      race.rivalAttackTimer -= dt;
      targetSpeed *= 1 + aggression * 0.17;
    }

    // Kai's signature Irohazaka jump — held for the decisive zone.
    if (rival.jump) {
      race.rivalJumpCooldown -= dt;
      const hairpinAhead = Math.abs(getTrackCurvature(race.rivalDistance + 10)) > 0.035;
      if (race.rivalJumpCooldown <= 0 && race.rivalJumpTimer <= 0 && hairpinAhead) {
        race.rivalJumpTimer = 0.7;
        race.rivalJumpCooldown = random(9, 14);
        race.rivalDistance += 14;
        race.rivalSpeed = Math.max(race.rivalSpeed, effSpeed);
        if (race.dialogTimer <= 0 && rival.dialogue?.overtake) {
          sayRival(rival.dialogue.overtake, 2);
        }
      }
      if (race.rivalJumpTimer > 0) {
        race.rivalJumpTimer -= dt;
        race.rivalSpeed = Math.max(race.rivalSpeed, effSpeed * 0.98);
      }
    }

    // Apex ace rubber-band: equal pace wheel to wheel, speeds up as he falls
    // behind, but if he's way too far back (~200 m) he backs off and waits
    // until the player is within ~60 m again. When HE is the one ahead, the
    // bigger his lead, the more he eases off — the player can always get
    // back into the fight, and the battle swings both ways.
    let chaserCap = effSpeed * 1.12;
    if (apexAce) {
      if (gap > 200) {
        targetSpeed = Math.min(targetSpeed, Math.max(60, race.speed * 0.82));
      } else if (gap > 0) {
        const chase = clamp(gap / 200, 0, 1);
        const chaseSpeed = Math.min(race.speed * (1 + chase * 0.04), playerMax * 0.97);
        targetSpeed = Math.max(targetSpeed, chaseSpeed);
        chaserCap = Math.min(Math.max(chaserCap, chaseSpeed + 2), playerMax * 0.97 + 2);
      } else if (race.elapsed > 6) {
        const lead = clamp(-gap / 150, 0, 1);
        targetSpeed = Math.min(targetSpeed, Math.max(60, race.rivalSpeed * (1 - lead * 0.35) - lead * 10));
      }
    }

    // Corner discipline: in a corner a rival can only hold or lose speed,
    // never gain it — and a rival AHEAD of you bleeds extra pace there, so
    // corners are where the player gets the pass done, not where the AI
    // mysteriously accelerates away.
    const rivalCorner = Math.abs(race.rivalSmCurv || 0);
    if (rivalCorner > 0.015) {
      const leadTax = gap < 0 ? clamp(-gap / 150, 0, 1) * 0.15 : 0;
      targetSpeed = Math.min(targetSpeed, Math.max(race.rivalSpeed * (1 - leadTax), 30));
    }

    // Launch grace: for the first few seconds a boss holds back — the player
    // always gets to lead at the start.
    if (apexAce && race.elapsed < 4) {
      targetSpeed = Math.min(targetSpeed, effSpeed * 0.6);
    }

    targetSpeed = Math.min(chaserCap, Math.max(0, targetSpeed));

    const aiAcceleration = (27 + difficulty * 9) * (apexAce ? 0.5 : 1);
    const aiBraking = 30 + difficulty * 13;
    const difference = targetSpeed - race.rivalSpeed;

    if (difference > 0) {
      race.rivalSpeed += Math.min(difference, aiAcceleration * dt);
    } else {
      race.rivalSpeed -= Math.min(-difference, aiBraking * dt);
    }

    const curvatureAhead = getTrackCurvature(race.rivalDistance + race.rivalSpeed * 0.4);
    const mastery = rival.lineMastery ? 1 : 0;
    const apexMaster = style.cornerKing ? 1 : 0;

    let lineTarget = clamp(
      curvatureAhead * (260 + mastery * 140 + apexMaster * 110),
      -1.3 - mastery * 0.3 - apexMaster * 0.35,
      1.3 + mastery * 0.3 + apexMaster * 0.35
    );

    // Hairpins: commit to the inside apex line instead of wobbling wide.
    if (inHairpin) {
      lineTarget = clamp(
        race.rivalSmCurv * (300 + mastery * 150 + cornering * 90 + apexMaster * 130),
        -1.35 - apexMaster * 0.4,
        1.35 + apexMaster * 0.4
      );
    }

    const playerBehind = gap < -8 && gap > -(apexAce ? 140 : 75);
    const playerAhead = gap > 0 && gap < (apexAce ? 260 : 120);

    if (apexAce && playerAhead && gap < 60) {
      lineTarget = race.lateral;
    } else if (playerBehind) {
      const blockBias = (0.25 + aggression * 0.5) * (apexAce ? 1.5 : 1);
      lineTarget = clamp(race.lateral + Math.sign(race.rivalLateral - race.lateral || 1) * blockBias, -1.5, 1.5);
    } else if (playerAhead && difficulty >= 2 && !(apexAce && gap < 260)) {
      lineTarget = race.lateral > 0 ? -1.2 : 1.2;
    }

    race.rivalLine = lerp(race.rivalLine, lineTarget, clamp(dt * (1.1 + mastery * 1.4), 0, 1));

    const laneChangeSpeed = 0.9 + difficulty * 0.22 + mastery * 1.2 + apexMaster * 1.6 + (inHairpin ? 0.8 : 0);
    race.rivalLateral = lerp(race.rivalLateral, race.rivalLine, clamp(dt * laneChangeSpeed, 0, 1));
    race.rivalLateral = clamp(race.rivalLateral, -1.6, 1.6);

    if (mastery) {
      race.rivalSpeed = Math.min(race.rivalSpeed * (1 + 0.05 * dt), effSpeed * 1.12);
    }

    // Drift pose through hairpins — tail slides toward the outside, nose
    // rotated into the corner (same visual language as the player's drift).
    const wantRivalDrift = inHairpin && race.rivalSpeed > 42;
    race.rivalDriftBlend = clamp((race.rivalDriftBlend || 0) + (wantRivalDrift ? 1 : -1) * dt * 3.4, 0, 1);
    const rivalDriftHeading = Math.sign(race.rivalSmCurv) * (0.24 + cornering * 0.2) * race.rivalDriftBlend;
    race.rivalHeading = lerp(race.rivalHeading || 0, rivalDriftHeading, clamp(dt * 6, 0, 1));

    race.rivalDistance += race.rivalSpeed * KMH_TO_MPS * dt;
  }

  // ---------------------------------------------------------
  // SECTOR TIMING
  // ---------------------------------------------------------

  function updateSectionTimes() {
    const total = raceCourseLength();
    const newSection = Math.min(2, Math.floor(race.distance / (total / 3)));
    if (newSection !== race.section) {
      race.section = newSection;
      race.bestSection = race.elapsed - race.sectionStart;
      race.sectionStart = race.elapsed;
      race.messageTimer = 2;
      race.lastMessage = "SECTION " + (race.section + 1);
    }
    race.sectionTime = race.elapsed - race.sectionStart;
  }

  function updateCamera(dt) {
    race.shake = Math.max(0, race.shake - dt * 7);
    if (race.messageTimer > 0) race.messageTimer -= dt;
    else if (race.lastMessage) race.lastMessage = "";
    updateCornerSign();
  }

  // ---------------------------------------------------------
  // BACKGROUND + SEASON GROUND
  // ---------------------------------------------------------

  function drawBackground() {
    const course = currentCourse();
    const season = currentSeason();
    const grassColor = SEASON_GRASS[season] || course.grass;

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    if (race.timeOfDay === "night") {
      sky.addColorStop(0, "#050a16");
      sky.addColorStop(1, grassColor);
    } else if (race.timeOfDay === "dusk") {
      sky.addColorStop(0, "#3a2a4e");
      sky.addColorStop(1, grassColor);
    } else {
      sky.addColorStop(0, course.sky);
      sky.addColorStop(1, grassColor);
    }

    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const textureOffset = (viewDistance() * PIXELS_PER_METER * 0.65) % 65;
    ctx.fillStyle = "rgba(0,0,0,.13)";
    for (let y = -65 + textureOffset; y < H + 65; y += 65) {
      ctx.fillRect(0, y, W, 2);
    }

    ctx.fillStyle = season === "winter" ? "rgba(20,26,30,.30)" : "rgba(8,15,13,.48)";
    ctx.fillRect(0, 0, 48, H);
    ctx.fillRect(W - 48, 0, 48, H);

    const starAlpha = race.timeOfDay === "night" ? 0.16 : 0.025;
    ctx.fillStyle = `rgba(255,255,255,${starAlpha})`;
    for (let i = 0; i < 12; i++) {
      const px = (i * 97 + textureOffset * 2) % W;
      const py = (i * 71 + textureOffset * 3) % H;
      ctx.beginPath();
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------------------------------------------------------
  // ROAD (with season surfaces: snow road, leaves, blossoms)
  // ---------------------------------------------------------

  function drawRoad() {
    const camera = getCamera();
    const season = currentSeason();
    const isSnow = season === "winter";
    const isFall = season === "fall";
    const isSpring = season === "spring";
    const course = currentCourse();

    const baseDistance = viewDistance();
    const start = Math.max(0, baseDistance - 35);
    const end = baseDistance + 65;
    const step = 1.5;

    const left = [];
    const right = [];
    const center = [];

    for (let d = start; d <= end; d += step) {
      const point = sampleTrack(d);
      const normal = trackRight(point);
      left.push(worldToScreen(point.x - normal.x * ROAD_HALF_WIDTH, point.y - normal.y * ROAD_HALF_WIDTH, camera));
      right.push(worldToScreen(point.x + normal.x * ROAD_HALF_WIDTH, point.y + normal.y * ROAD_HALF_WIDTH, camera));
      center.push(worldToScreen(point.x, point.y, camera));
    }

    function fillRoadBand(from, to, color) {
      ctx.beginPath();
      from.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      for (let i = to.length - 1; i >= 0; i--) {
        ctx.lineTo(to[i].x, to[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }

    const dirtLeft = [];
    const dirtRight = [];
    for (let d = start; d <= end; d += step) {
      const point = sampleTrack(d);
      const normal = trackRight(point);
      dirtLeft.push(worldToScreen(point.x - normal.x * (ROAD_HALF_WIDTH + 1.2), point.y - normal.y * (ROAD_HALF_WIDTH + 1.2), camera));
      dirtRight.push(worldToScreen(point.x + normal.x * (ROAD_HALF_WIDTH + 1.2), point.y + normal.y * (ROAD_HALF_WIDTH + 1.2), camera));
    }

    fillRoadBand(dirtLeft, dirtRight, isSnow ? "#e6eaee" : "#202522");
    fillRoadBand(left, right, isSnow ? "#c3c9d1" : course.road);

    // Ground scatter: fall leaves (more), spring blossoms (light).
    const groundColors = isFall
      ? ["#b06a24", "#8f5a1e", "#c98a2e"]
      : isSpring ? ["#f3b8c6", "#f7cdd8"] : null;

    if (groundColors) {
      const spacing = isFall ? 2.2 : 3;
      const density = isFall ? 3 : 5;
      const firstMark = Math.ceil(start / spacing) * spacing;
      for (let d = firstMark; d <= end; d += spacing) {
        const seed = Math.floor(d * 7.3);
        if (seed % density >= 2) continue;
        const point = sampleTrack(d);
        const normal = trackRight(point);
        const lat = (((seed * 37) % 100) / 50 - 1) * (ROAD_HALF_WIDTH + 0.9);
        const p = worldToScreen(point.x + normal.x * lat, point.y + normal.y * lat, camera);
        if (p.x < -30 || p.x > W + 30) continue;
        ctx.fillStyle = groundColors[seed % groundColors.length];
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((seed % 7) * 0.5);
        ctx.fillRect(-3, -1.4, 6, 2.8);
        if (isSpring && seed % 3 === 0) {
          ctx.beginPath();
          ctx.arc(p.x + 4, p.y + 2, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Winter: tire prints packed into the snow.
    if (isSnow) {
      [-0.85, 0.85].forEach(off => {
        ctx.beginPath();
        let started = false;
        for (let d = start; d <= end; d += step) {
          const position = trackPosition(d, off);
          const p = worldToScreen(position.x, position.y, camera);
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.strokeStyle = "rgba(96,104,114,.55)";
        ctx.lineWidth = 5;
        ctx.setLineDash([18, 26]);
        ctx.lineDashOffset = 0;
        ctx.stroke();
        ctx.setLineDash([]);
      });
    }

    ctx.strokeStyle = isSnow ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.045)";
    ctx.lineWidth = 1;
    for (let i = 0; i < center.length; i += 4) {
      const p = center[i];
      ctx.beginPath();
      ctx.moveTo(p.x - 5, p.y);
      ctx.lineTo(p.x + 5, p.y);
      ctx.stroke();
    }

    ctx.lineWidth = 4;
    ctx.strokeStyle = isSnow ? "#9aa1a9" : "#e1dfd3";
    [left, right].forEach(side => {
      ctx.beginPath();
      side.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    });

    ctx.strokeStyle = isSnow ? "#8a8f96" : "#e8dca9";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([24, 24]);
    ctx.lineDashOffset = -((baseDistance * PIXELS_PER_METER) % 48);
    ctx.beginPath();
    center.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    const firstMark = Math.ceil(start / 34) * 34;
    for (let d = firstMark; d <= end; d += 34) {
      const point = sampleTrack(d);
      const normal = trackRight(point);
      const a = worldToScreen(point.x - normal.x * (ROAD_HALF_WIDTH - 0.35), point.y - normal.y * (ROAD_HALF_WIDTH - 0.35), camera);
      const b = worldToScreen(point.x + normal.x * (ROAD_HALF_WIDTH - 0.35), point.y + normal.y * (ROAD_HALF_WIDTH - 0.35), camera);
      ctx.strokeStyle = isSnow ? "rgba(70,76,84,.30)" : "rgba(255,255,255,.13)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Winter snow piles heaped along the guardrails.
    if (isSnow) {
      const firstPile = Math.ceil(start / 7) * 7;
      for (let d = firstPile; d <= end; d += 7) {
        const seed = Math.floor(d / 7);
        const point = sampleTrack(d);
        const normal = trackRight(point);
        const side = seed % 2 === 0 ? -1 : 1;
        const offset = ROAD_HALF_WIDTH + GUARDRAIL_OFFSET + 0.4;
        const p = worldToScreen(point.x + normal.x * offset * side, point.y + normal.y * offset * side, camera);
        if (p.x < -20 || p.x > W + 20) continue;
        const r = 4 + (seed % 3) * 1.6;
        ctx.fillStyle = "#f2f4f7";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(178,188,198,.6)";
        ctx.beginPath();
        ctx.ellipse(p.x + r * 0.3, p.y + r * 0.2, r * 0.6, r * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const firstPost = Math.ceil(start / 11) * 11;
    for (let d = firstPost; d <= end; d += 11) {
      const point = sampleTrack(d);
      const normal = trackRight(point);
      for (const side of [-1, 1]) {
        const postX = point.x + normal.x * (ROAD_HALF_WIDTH + 1.1) * side;
        const postY = point.y + normal.y * (ROAD_HALF_WIDTH + 1.1) * side;
        const p = worldToScreen(postX, postY, camera);
        if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) continue;
        ctx.fillStyle = "#e7e7e7";
        ctx.fillRect(p.x - 2.5, p.y - 7, 5, 14);
        ctx.fillStyle = "#d83b2b";
        ctx.fillRect(p.x - 2.5, p.y - 7, 5, 5);
      }
    }

    if (race.mode !== "endless") {
      drawFinishLine(camera, start, end);
    }
  }

  function drawFinishLine(camera, start, end) {
    const finish = currentCourse().length;
    if (finish < start - 5 || finish > end + 5) return;
    const point = sampleTrack(finish);
    const normal = trackRight(point);
    const a = worldToScreen(point.x - normal.x * ROAD_HALF_WIDTH, point.y - normal.y * ROAD_HALF_WIDTH, camera);
    const b = worldToScreen(point.x + normal.x * ROAD_HALF_WIDTH, point.y + normal.y * ROAD_HALF_WIDTH, camera);
    const stripes = 8;
    for (let i = 0; i < stripes; i++) {
      const t0 = i / stripes;
      const t1 = (i + 0.5) / stripes;
      const c0 = { x: lerp(a.x, b.x, t0), y: lerp(a.y, b.y, t0) };
      const c1 = { x: lerp(a.x, b.x, t1), y: lerp(a.y, b.y, t1) };
      ctx.strokeStyle = i % 2 === 0 ? "#ffffff" : "#1a1a1a";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(c0.x, c0.y);
      ctx.lineTo(c1.x, c1.y);
      ctx.stroke();
    }
  }

  // ---------------------------------------------------------
  // SCENERY
  // ---------------------------------------------------------

  function getSmoothCurvature(distance) {
    let sum = 0;
    for (let i = -2; i <= 2; i++) {
      sum += getTrackCurvature(Math.max(0, distance + i * 6));
    }
    return sum / 5;
  }

  function drawCliffs(camera, start, end) {
    if (gfxLevel() < 1) return;

    const railOffset = ROAD_HALF_WIDTH + GUARDRAIL_OFFSET;
    const step = 5;

    for (let d = start; d < end; d += step) {
      const nextD = Math.min(end, d + step);
      const curve = getSmoothCurvature(d);

      if (Math.abs(curve) > 0.02) {
        race.cliffWallSide = curve > 0 ? 1 : -1;
      }

      const pointA = sampleTrack(d);
      const pointB = sampleTrack(nextD);
      const rightA = trackRight(pointA);
      const rightB = trackRight(pointB);
      const seed = Math.floor(d / step);
      const wallSide = race.cliffWallSide;

      const wallInner = railOffset - 0.4;
      const wallOuter = railOffset + 3.4;

      const w1 = worldToScreen(pointA.x + rightA.x * wallInner * wallSide, pointA.y + rightA.y * wallInner * wallSide, camera);
      const w2 = worldToScreen(pointA.x + rightA.x * wallOuter * wallSide, pointA.y + rightA.y * wallOuter * wallSide, camera);
      const w3 = worldToScreen(pointB.x + rightB.x * wallOuter * wallSide, pointB.y + rightB.y * wallOuter * wallSide, camera);
      const w4 = worldToScreen(pointB.x + rightB.x * wallInner * wallSide, pointB.y + rightB.y * wallInner * wallSide, camera);

      const rockShades = ["#4a413a", "#413931", "#37302a", "#453b33"];
      ctx.fillStyle = rockShades[seed % 4];
      ctx.beginPath();
      ctx.moveTo(w1.x, w1.y);
      ctx.lineTo(w2.x, w2.y);
      ctx.lineTo(w3.x, w3.y);
      ctx.lineTo(w4.x, w4.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(0,0,0,.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w2.x, w2.y);
      ctx.lineTo(w3.x, w3.y);
      ctx.stroke();

      ctx.strokeStyle = currentSeason() === "winter" ? "rgba(90,102,110,.95)" : "rgba(22,54,34,.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w2.x, w2.y);
      ctx.lineTo(w3.x, w3.y);
      ctx.stroke();

      const dropSide = -wallSide;
      const dropNear = railOffset + 0.8;
      const dropFar = railOffset + 7;

      const d1 = worldToScreen(pointA.x + rightA.x * dropNear * dropSide, pointA.y + rightA.y * dropNear * dropSide, camera);
      const d2 = worldToScreen(pointA.x + rightA.x * dropFar * dropSide, pointA.y + rightA.y * dropFar * dropSide, camera);
      const d3 = worldToScreen(pointB.x + rightB.x * dropFar * dropSide, pointB.y + rightB.y * dropFar * dropSide, camera);
      const d4 = worldToScreen(pointB.x + rightB.x * dropNear * dropSide, pointB.y + rightB.y * dropNear * dropSide, camera);

      ctx.fillStyle = "rgba(5,9,13,.92)";
      ctx.beginPath();
      ctx.moveTo(d1.x, d1.y);
      ctx.lineTo(d2.x, d2.y);
      ctx.lineTo(d3.x, d3.y);
      ctx.lineTo(d4.x, d4.y);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 2; i++) {
        const mid = (d + nextD) / 2;
        const midPoint = sampleTrack(mid);
        const midRight = trackRight(midPoint);
        const offset = dropNear + 1.8 + i * 2.3;
        const p = worldToScreen(midPoint.x + midRight.x * offset * dropSide, midPoint.y + midRight.y * offset * dropSide, camera);
        const size = 8 + ((seed + i * 3) % 3) * 2;
        ctx.fillStyle = i === 0 ? "#0d2317" : "#081a11";
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawTree(x, y, size) {
    ctx.fillStyle = "#39291c";
    ctx.fillRect(x - 3, y - 1, 6, size + 9);

    const isSnow = race.weather === "snow" || currentSeason() === "winter";

    ctx.fillStyle = isSnow ? "#9fb4bd" : "#0c2b1c";
    ctx.beginPath();
    ctx.arc(x + size * 0.18, y - 2, size * 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isSnow ? "#bdcbd2" : "#103522";
    ctx.beginPath();
    ctx.arc(x - size * 0.15, y - 6, size * 0.75, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,.07)";
    ctx.beginPath();
    ctx.arc(x - size * 0.45, y - 11, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBuilding(x, y, scale, variant) {
    const w = 34 * scale;
    const h = 26 * scale;

    ctx.fillStyle = variant % 2 === 0 ? "#4a3327" : "#3c4450";
    ctx.beginPath();
    ctx.moveTo(x - w / 2 - 4, y - h);
    ctx.lineTo(x, y - h - 12 * scale);
    ctx.lineTo(x + w / 2 + 4, y - h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = variant % 2 === 0 ? "#6b5a48" : "#5d6470";
    ctx.fillRect(x - w / 2, y - h, w, h);

    const glowing = race.timeOfDay !== "day";
    ctx.fillStyle = glowing ? "#ffd884" : "#2c3644";
    ctx.fillRect(x - w * 0.3, y - h * 0.72, w * 0.22, h * 0.3);
    ctx.fillRect(x + w * 0.1, y - h * 0.72, w * 0.22, h * 0.3);
  }

  function drawScenery() {
    const camera = getCamera();
    const baseDistance = viewDistance();
    const start = Math.max(0, baseDistance - 40);
    const end = baseDistance + 95;
    const highGraphics = gfxLevel() >= 1;

    if (highGraphics) {
      const firstBuilding = Math.floor(start / 47) * 47;
      for (let d = firstBuilding; d <= end; d += 47) {
        const seed = Math.floor(d / 47);
        if (seed % 3 === 0) continue;
        const point = sampleTrack(d);
        const normal = trackRight(point);
        const side = seed % 2 === 0 ? -1 : 1;
        const distanceFromRoad = ROAD_HALF_WIDTH + 6.5;
        const screen = worldToScreen(point.x + normal.x * distanceFromRoad * side, point.y + normal.y * distanceFromRoad * side, camera);
        if (screen.x < -90 || screen.x > W + 90 || screen.y < -90 || screen.y > H + 90) continue;
        drawBuilding(screen.x, screen.y, 1 + (seed % 3) * 0.25, seed);
      }
    }

    drawCliffs(camera, start, end);

    const firstRail = Math.floor(start / 8) * 8;
    for (let d = firstRail; d <= end; d += 8) {
      const nextD = d + 8;
      const a = sampleTrack(d);
      const b = sampleTrack(nextD);
      const normalA = trackRight(a);
      const normalB = trackRight(b);

      for (const side of [-1, 1]) {
        const offset = ROAD_HALF_WIDTH + GUARDRAIL_OFFSET;
        const p1 = worldToScreen(a.x + normalA.x * offset * side, a.y + normalA.y * offset * side, camera);
        const p2 = worldToScreen(b.x + normalB.x * offset * side, b.y + normalB.y * offset * side, camera);

        if ((p1.x < -80 && p2.x < -80) || (p1.x > W + 80 && p2.x > W + 80) ||
          (p1.y < -80 && p2.y < -80) || (p1.y > H + 80 && p2.y > H + 80)) continue;

        ctx.strokeStyle = "rgba(0,0,0,.55)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p1.x, p1.y + 6);
        ctx.stroke();

        ctx.strokeStyle = "rgba(0,0,0,.55)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y + 2);
        ctx.lineTo(p2.x, p2.y + 2);
        ctx.stroke();

        ctx.strokeStyle = "#9da7a8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = "rgba(235,240,235,.65)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y - 1);
        ctx.lineTo(p2.x, p2.y - 1);
        ctx.stroke();
      }
    }

    const firstTree = Math.floor(start / 13) * 13;
    for (let d = firstTree; d <= end; d += 13) {
      const point = sampleTrack(d);
      const normal = trackRight(point);
      for (const side of [-1, 1]) {
        const rows = side === race.cliffWallSide ? 2 : 1;
        for (let row = 0; row < rows; row++) {
          const distanceFromRoad = ROAD_HALF_WIDTH + 7 + (Math.floor(d / 13) % 3) * 2.5 + row * 3.2;
          const worldX = point.x + normal.x * distanceFromRoad * side;
          const worldY = point.y + normal.y * distanceFromRoad * side;
          const screen = worldToScreen(worldX, worldY, camera);
          if (screen.x < -70 || screen.x > W + 70 || screen.y < -70 || screen.y > H + 70) continue;
          const variation = Math.abs(Math.floor(d / 13)) % 4;
          drawTree(screen.x, screen.y, 11 + variation * 3 - row * 2);
        }
      }
    }
  }

  // ---------------------------------------------------------
  // CAR BODY SHAPES (top-down)
  // ---------------------------------------------------------

  const CAR_TOP_BASES = ["img/cars/top/", "https://cdn.jsdelivr.net/gh/wwgv9vc64b-cell/touge-legends@main/img/cars/top/"];
  const carTopImgCache = new Map();
  const carTopTintCache = new Map();

  function getCarTopImage(model) {
    if (carTopImgCache.has(model)) return carTopImgCache.get(model);
    carTopImgCache.set(model, null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    let idx = 0;
    img.onload = () => {
      carTopImgCache.set(model, img);
      carTopTintCache.forEach((v, key) => { if (key.startsWith(model + "|")) carTopTintCache.delete(key); });
    };
    img.onerror = () => {
      idx++;
      if (idx < CAR_TOP_BASES.length) { img.src = CAR_TOP_BASES[idx] + model + ".png"; return; }
      carTopImgCache.set(model, null);
    };
    img.src = CAR_TOP_BASES[0] + model + ".png";
    return null;
  }

  function isCarTopBodyPixel(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max < 116) return false;
    const sat = max === 0 ? 0 : (max - min) / max;
    return sat < 0.18;
  }

  function getTintedCarSprite(model, color) {
    const img = getCarTopImage(model);
    if (!img || !img.width) return null;
    const key = model + "|" + color;
    const hit = carTopTintCache.get(key);
    if (hit) return hit;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const c2 = canvas.getContext("2d");
      c2.drawImage(img, 0, 0);
      const id = c2.getImageData(0, 0, canvas.width, canvas.height);
      const d = id.data;
      const pr = parseInt(color.slice(1, 3), 16) / 255;
      const pg = parseInt(color.slice(3, 5), 16) / 255;
      const pb = parseInt(color.slice(5, 7), 16) / 255;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 10) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r > 60 && g > 150 && b < 110 && g > r + 40 && g > b + 40) { d[i + 3] = 0; continue; }
        if (isCarTopBodyPixel(r, g, b)) {
          d[i] = Math.min(255, Math.round(r * pr));
          d[i + 1] = Math.min(255, Math.round(g * pg));
          d[i + 2] = Math.min(255, Math.round(b * pb));
        }
      }
      c2.putImageData(id, 0, 0);
      carTopTintCache.set(key, canvas);
      return canvas;
    } catch (err) { return null; }
  }

  function drawCarBody(model) {
    ctx.beginPath();
    if (model === "ae86" || model === "ae85" || model === "ae86-levin" || model === "takumi86" || model === "shinji-levin") {
      ctx.moveTo(-13, -37);
      ctx.lineTo(13, -37);
      ctx.lineTo(17, -31);
      ctx.lineTo(18, -22);
      ctx.lineTo(17, 24);
      ctx.lineTo(13, 36);
      ctx.lineTo(-13, 36);
      ctx.lineTo(-17, 24);
      ctx.lineTo(-18, -22);
      ctx.lineTo(-17, -31);
      ctx.closePath();
    } else if (model === "fd3s") {
      ctx.moveTo(-9, -39);
      ctx.quadraticCurveTo(-17, -38, -18, -25);
      ctx.quadraticCurveTo(-20, -8, -18, 17);
      ctx.quadraticCurveTo(-17, 34, -9, 38);
      ctx.quadraticCurveTo(0, 41, 9, 38);
      ctx.quadraticCurveTo(17, 34, 18, 17);
      ctx.quadraticCurveTo(20, -8, 18, -25);
      ctx.quadraticCurveTo(17, -38, 9, -39);
      ctx.closePath();
    } else if (model === "fc3s" || model === "sw20") {
      ctx.moveTo(-11, -39);
      ctx.quadraticCurveTo(-17, -37, -18, -25);
      ctx.lineTo(-17, 23);
      ctx.quadraticCurveTo(-16, 35, -11, 37);
      ctx.lineTo(11, 37);
      ctx.quadraticCurveTo(16, 35, 17, 23);
      ctx.lineTo(18, -25);
      ctx.quadraticCurveTo(17, -37, 11, -39);
      ctx.closePath();
    } else if (model === "s13" || model === "sil80" || model === "s15" || model === "celica") {
      ctx.moveTo(0, -41);
      ctx.lineTo(12, -37);
      ctx.quadraticCurveTo(17, -34, 18, -22);
      ctx.lineTo(17, 23);
      ctx.quadraticCurveTo(16, 34, 11, 37);
      ctx.lineTo(-11, 37);
      ctx.quadraticCurveTo(-16, 34, -17, 23);
      ctx.lineTo(-18, -22);
      ctx.quadraticCurveTo(-17, -34, -12, -37);
      ctx.closePath();
    } else if (model === "ek9" || model === "eg6") {
      ctx.moveTo(-12, -36);
      ctx.lineTo(12, -36);
      ctx.lineTo(17, -29);
      ctx.lineTo(17, 25);
      ctx.lineTo(13, 36);
      ctx.lineTo(-13, 36);
      ctx.lineTo(-17, 25);
      ctx.lineTo(-17, -29);
      ctx.closePath();
    } else if (model === "r32" || model === "evo4" || model === "evo3" || model === "b22b") {
      ctx.moveTo(-13, -39);
      ctx.lineTo(13, -39);
      ctx.lineTo(18, -32);
      ctx.lineTo(18, 29);
      ctx.lineTo(13, 38);
      ctx.lineTo(-13, 38);
      ctx.lineTo(-18, 29);
      ctx.lineTo(-18, -32);
      ctx.closePath();
    } else {
      ctx.moveTo(-12, -36);
      ctx.lineTo(12, -36);
      ctx.quadraticCurveTo(18, -30, 17, -15);
      ctx.lineTo(17, 23);
      ctx.quadraticCurveTo(15, 36, 0, 38);
      ctx.quadraticCurveTo(-15, 36, -17, 23);
      ctx.lineTo(-17, -15);
      ctx.quadraticCurveTo(-18, -30, -12, -36);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }

  function drawCarTopDown(x, y, model, color, angle = 0, isPlayer = false, lights = true) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.fillStyle = "rgba(0,0,0,.42)";
    ctx.beginPath();
    ctx.ellipse(3, 6, 22, 43, 0, 0, Math.PI * 2);
    ctx.fill();

    const topSprite = getTintedCarSprite(model, color);
    if (topSprite) {
      const k = 92 / Math.max(topSprite.width, topSprite.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(topSprite, -topSprite.width * k / 2, -topSprite.height * k / 2, topSprite.width * k, topSprite.height * k);
      ctx.restore();
      return;
    }

    const steerAngle = isPlayer ? race.steering * 0.32 : 0;

    ctx.fillStyle = "#08090b";
    ctx.save();
    ctx.translate(-15.5, -18);
    ctx.rotate(steerAngle);
    ctx.fillRect(-3.5, -8, 7, 16);
    ctx.restore();

    ctx.save();
    ctx.translate(15.5, -18);
    ctx.rotate(steerAngle);
    ctx.fillRect(-3.5, -8, 7, 16);
    ctx.restore();

    ctx.fillRect(-19, 12, 7, 16);
    ctx.fillRect(12, 12, 7, 16);

    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(0,0,0,.72)";
    ctx.lineWidth = 1.6;
    drawCarBody(model);

    ctx.strokeStyle = "rgba(255,255,255,.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-15, -16);
    ctx.lineTo(-15, 22);
    ctx.moveTo(15, -16);
    ctx.lineTo(15, 22);
    ctx.stroke();

    ctx.fillStyle = "#172b3b";
    ctx.beginPath();
    ctx.moveTo(-11, -23);
    ctx.lineTo(-8, -30);
    ctx.quadraticCurveTo(0, -33, 8, -30);
    ctx.lineTo(11, -23);
    ctx.lineTo(10, -11);
    ctx.lineTo(-10, -11);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#20394c";
    ctx.beginPath();
    ctx.moveTo(-10, 13);
    ctx.lineTo(10, 13);
    ctx.lineTo(9, 26);
    ctx.quadraticCurveTo(0, 30, -9, 26);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(12,20,28,.32)";
    ctx.fillRect(-10, -10, 20, 22);

    ctx.fillStyle = "#172b3b";
    ctx.fillRect(-15, -8, 4, 18);
    ctx.fillRect(11, -8, 4, 18);

    if (model === "ae86" || model === "takumi86") {
      ctx.fillStyle = model === "takumi86" ? "#17191b" : "#17191a";
      ctx.fillRect(-13, -36, 26, 7);
      ctx.fillStyle = model === "takumi86" ? "#f4f6ee" : "#d7d8d5";
      ctx.fillRect(-13, -31, 5, 3);
      ctx.fillRect(8, -31, 5, 3);
      ctx.fillStyle = "#252525";
      ctx.fillRect(-13, -2, 26, 2);
    } else if (model === "ae85" || model === "ae86-levin" || model === "shinji-levin") {
      ctx.fillStyle = "#fff0b2";
      ctx.fillRect(-13, -36, 7, 4);
      ctx.fillRect(6, -36, 7, 4);
      ctx.fillStyle = "#242424";
      ctx.fillRect(-11, -1, 22, 3);
      ctx.fillStyle = "#b7b7b7";
      ctx.fillRect(-5, -36, 10, 2);
    } else if (model === "fd3s") {
      ctx.fillStyle = "#fff0b2";
      ctx.fillRect(-13, -37, 6, 3);
      ctx.fillRect(7, -37, 6, 3);
      ctx.fillStyle = "rgba(10,10,10,.5)";
      ctx.fillRect(-10, -33, 20, 2);
    } else if (model === "fc3s" || model === "sw20") {
      ctx.fillStyle = "#fff0b2";
      ctx.fillRect(-14, -37, 8, 3);
      ctx.fillRect(6, -37, 8, 3);
      ctx.fillStyle = "#202020";
      ctx.fillRect(-13, -33, 26, 3);
    } else if (model === "s13" || model === "sil80" || model === "s15" || model === "celica") {
      ctx.fillStyle = "#fff0b2";
      ctx.fillRect(-14, -37, 7, 3);
      ctx.fillRect(7, -37, 7, 3);
      if (model === "celica") {
        ctx.fillStyle = "#1a2a20";
        ctx.fillRect(-6, -41, 12, 3);
      }
      ctx.fillStyle = "#242424";
      ctx.fillRect(-12, -33, 24, 3);
    } else if (model === "ek9" || model === "eg6") {
      ctx.fillStyle = "#fff0b2";
      ctx.fillRect(-13, -35, 6, 3);
      ctx.fillRect(7, -35, 6, 3);
      ctx.fillStyle = "#252525";
      ctx.fillRect(-14, -31, 28, 3);
    } else if (model === "r32" || model === "evo4" || model === "evo3" || model === "b22b") {
      ctx.fillStyle = "#fff0b2";
      ctx.fillRect(-14, -37, 7, 3);
      ctx.fillRect(7, -37, 7, 3);
      if (model === "evo3" || model === "b22b") {
        ctx.fillStyle = "#15181c";
        ctx.fillRect(-7, -40, 14, 5);
      }
      ctx.fillStyle = "#222";
      ctx.fillRect(-14, -33, 28, 4);
    }

    ctx.fillStyle = "#e9362d";
    ctx.fillRect(-13, 33, 8, 3);
    ctx.fillRect(5, 33, 8, 3);

    if (isPlayer && lights && race.mode !== "2p" && (race.keys.KeyS || race.keys.ArrowDown) && race.speed > 2) {
      ctx.fillStyle = "rgba(255,45,45,.4)";
      ctx.beginPath();
      ctx.arc(-9, 39, 7, 0, Math.PI * 2);
      ctx.arc(9, 39, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(15,15,15,.75)";
    ctx.fillRect(-13, 36, 26, 2);

    ctx.strokeStyle = "rgba(0,0,0,.38)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-15, 1);
    ctx.lineTo(-15, 12);
    ctx.moveTo(15, 1);
    ctx.lineTo(15, 12);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.fillRect(-20, -15, 4, 6);
    ctx.fillRect(16, -15, 4, 6);

    if (isPlayer) {
      ctx.strokeStyle = "#ff9b16";
      ctx.lineWidth = 2;
      ctx.strokeRect(-22, -42, 44, 84);
    }

    ctx.restore();
  }

  // ---------------------------------------------------------
  // DRAW CARS (includes practice ghost)
  // ---------------------------------------------------------

  function drawHeadlightCone(x, y, angle) {
    const night = race.timeOfDay === "night";
    const ultra = gfxLevel() >= 2;
    const len = (night ? 150 : 110) * (ultra ? 1.25 : 1);
    const spread = night ? 50 : 40;
    const alpha = (night ? 0.32 : 0.16) + (ultra ? 0.08 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, -30, 0, -30 - len);
    g.addColorStop(0, `rgba(255,238,180,${alpha})`);
    g.addColorStop(1, "rgba(255,238,180,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-14, -30);
    ctx.lineTo(-spread, -30 - len);
    ctx.lineTo(spread, -30 - len);
    ctx.lineTo(14, -30);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCars() {
    const camera = getCamera();
    const cars = [];

    if (race.mode === "2p") {
      const car1 = CARS[race.p1CarId] || currentCar();
      const car2 = CARS[race.p2CarId] || CARS.s13;
      const pos1 = trackPosition(race.distance, race.lateral);
      const pos2 = trackPosition(race.p2.distance, race.p2.lateral);
      const s1 = worldToScreen(pos1.x, pos1.y, camera);
      const s2 = worldToScreen(pos2.x, pos2.y, camera);

      if (s1.x > -100 && s1.x < W + 100 && s1.y > -110 && s1.y < H + 110) {
        cars.push({ x: s1.x, y: s1.y, model: car1.model, color: getCarColor(car1), angle: race.headingOffset * 0.85, isPlayer: true });
      }
      if (s2.x > -100 && s2.x < W + 100 && s2.y > -110 && s2.y < H + 110) {
        cars.push({ x: s2.x, y: s2.y, model: car2.model, color: getCarColor(car2), angle: race.p2.headingOffset * 0.85, isPlayer: false });
      }
    } else {
      if ((race.practice || race.mode === "timeattack") && race.ghost && race.ghost.samples?.length) {
        const samples = race.ghost.samples;
        const idx = race.elapsed / GHOST_INTERVAL;
        const i0 = Math.floor(idx);
        if (i0 < samples.length) {
          const t = idx - i0;
          const a = samples[i0];
          const b = samples[Math.min(i0 + 1, samples.length - 1)];
          const position = trackPosition(lerp(a.d, b.d, t), lerp(a.l, b.l, t));
          const p = worldToScreen(position.x, position.y, camera);
          const ghostCar = CARS[race.ghost.carId] || currentCar();
          cars.push({ x: p.x, y: p.y, model: ghostCar.model, color: "#cfd8e0", angle: lerp(a.h, b.h, t) * 0.85, isPlayer: false, ghost: true });
        }
      }

      (race.traffic || []).forEach(tv => {
        const tvPos = trackPosition(tv.distance, tv.lateral);
        const tvScreen = worldToScreen(tvPos.x, tvPos.y, camera);
        if (tvScreen.x > -100 && tvScreen.x < W + 100 && tvScreen.y > -110 && tvScreen.y < H + 110) {
          const tvAngle = Math.atan2(
            camera.rx * tvPos.tx + camera.ry * tvPos.ty,
            camera.fx * tvPos.tx + camera.fy * tvPos.ty
          );
          cars.push({ x: tvScreen.x, y: tvScreen.y, model: tv.carId, color: "#97a1ad", angle: tvAngle, isPlayer: false });
        }
      });

      const car = currentCar();
      const playerAir = race.playerJumpTimer > 0;
      cars.push({ x: W / 2, y: PLAYER_SCREEN_Y + (playerAir ? -34 : 0), model: car.model, color: getCarColor(car), angle: race.headingOffset * 0.85, isPlayer: true, jump: playerAir });

      if (race.mode === "single" && !race.practice) {
        const rival = currentRival();
        const rivalPosition = trackPosition(race.rivalDistance, race.rivalLateral);
        const rivalScreen = worldToScreen(rivalPosition.x, rivalPosition.y, camera);
        const relativeAngle = Math.atan2(
          camera.rx * rivalPosition.tx + camera.ry * rivalPosition.ty,
          camera.fx * rivalPosition.tx + camera.fy * rivalPosition.ty
        );
        if (rivalScreen.x > -100 && rivalScreen.x < W + 100 && rivalScreen.y > -110 && rivalScreen.y < H + 110) {
          cars.push({ x: rivalScreen.x, y: rivalScreen.y + (race.rivalJumpTimer > 0 ? -34 : 0), model: RIVAL_TOP[rival.id] || rival.carId, color: rival.carColor, angle: relativeAngle + (race.rivalHeading || 0) * 0.85, isPlayer: false, jump: race.rivalJumpTimer > 0 });
        }
      }
    }

    const darkEnough = gfxLevel() >= 1 && (race.timeOfDay === "night" || race.timeOfDay === "dusk");
    if (darkEnough) {
      cars.forEach(c => drawHeadlightCone(c.x, c.y, c.angle));
    }

    cars.forEach(c => {
      if (c.ghost) {
        ctx.save();
        ctx.globalAlpha = 0.38;
        drawCarTopDown(c.x, c.y, c.model, c.color, c.angle, false, false);
        ctx.restore();
        return;
      }
      if (c.isPlayer && race.boosting && gfxLevel() >= 1) {
        const glow = ctx.createRadialGradient(c.x, c.y + 52, 4, c.x, c.y + 52, 46);
        glow.addColorStop(0, "rgba(255,170,60,.5)");
        glow.addColorStop(1, "rgba(255,120,30,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + 52, 26, 42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawCarTopDown(c.x, c.y, c.model, c.color, c.angle, c.isPlayer, !darkEnough);
      if (c.jump && (race.rivalJumpTimer > 0.3 || race.playerJumpTimer > 0.3)) {
        createSparks(c.x, c.y + 30, 2);
      }
    });
  }

  function drawTireMarks() {
    if (!race.tireMarks.length) return;
    const camera = getCamera();
    race.tireMarks.forEach(mark => {
      const position = trackPosition(mark.distance, mark.lateral);
      const p = worldToScreen(position.x, position.y, camera);
      ctx.fillStyle = `rgba(5,5,5,${mark.alpha * 0.45})`;
      ctx.fillRect(p.x - 13, p.y - 3, 4, 13);
      ctx.fillRect(p.x + 9, p.y - 3, 4, 13);
    });
  }

  // ---------------------------------------------------------
  // MINIMAP
  // ---------------------------------------------------------

  function drawMiniMap(view) {
    let canvas = minimapCanvas;
    let mapCtx = minimapContext;
    let selfDist = race.distance;
    let selfLat = race.lateral;
    let other = null;
    let ringColor = "#35c8ff";
    let selfGlow = "rgba(53,200,255,.9)";
    let small = false;
    if (race.mode === "2p") {
      if (view === "right") {
        canvas = minimapCanvasP2;
        mapCtx = minimapContextP2;
        selfDist = race.p2.distance;
        selfLat = race.p2.lateral;
        other = { dist: race.distance, lat: race.lateral, color: "#7fd4ff" };
        ringColor = "#35d06a";
        selfGlow = "rgba(53,208,106,.9)";
      } else {
        canvas = minimapCanvasP1;
        mapCtx = minimapContextP1;
        other = { dist: race.p2.distance, lat: race.p2.lateral, color: "#35d06a" };
      }
      small = true;
      if (!canvas || !mapCtx) return;
    } else if (!canvas || !mapCtx) return;

    const mapW = canvas.width;
    const mapH = canvas.height;
    const cx = mapW / 2;
    const cy = mapH / 2;
    const R = Math.min(mapW, mapH) / 2 - 4;

    mapCtx.clearRect(0, 0, mapW, mapH);

    mapCtx.save();
    mapCtx.beginPath();
    mapCtx.arc(cx, cy, R, 0, Math.PI * 2);
    mapCtx.closePath();
    mapCtx.fillStyle = "rgba(7,11,19,.88)";
    mapCtx.fill();
    mapCtx.clip();

    mapCtx.strokeStyle = "rgba(90,170,220,.14)";
    mapCtx.lineWidth = 1;
    for (let gx = cx % 26; gx < mapW; gx += 26) {
      mapCtx.beginPath();
      mapCtx.moveTo(gx, cy - R);
      mapCtx.lineTo(gx, cy + R);
      mapCtx.stroke();
    }
    for (let gy = cy % 26; gy < mapH; gy += 26) {
      mapCtx.beginPath();
      mapCtx.moveTo(cx - R, gy);
      mapCtx.lineTo(cx + R, gy);
      mapCtx.stroke();
    }

    const zoom = minimapZoom();
    const is2P = race.mode === "2p";
    const playerDist = selfDist;
    const courseLength = raceCourseLength();

    const center = trackPosition(playerDist, 0);
    const theta = Math.atan2(center.tx, -center.ty);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const ppm = (R * 1.5) / zoom.ahead;
    const playerX = cx;
    const playerY = cy + R * 0.3;

    function toMap(worldX, worldY) {
      const dx = worldX - center.x;
      const dy = worldY - center.y;
      const rx = dx * cosT + dy * sinT;
      const ry = -dx * sinT + dy * cosT;
      return { x: playerX + rx * ppm, y: playerY + ry * ppm };
    }

    const startD = Math.max(0, playerDist - zoom.behind);
    const endD = playerDist + zoom.ahead;
    const road = [];
    for (let d = startD; d <= endD; d += 4) {
      const pt = trackPosition(d, 0);
      road.push(toMap(pt.x, pt.y));
    }
    const endPt = trackPosition(endD, 0);
    road.push(toMap(endPt.x, endPt.y));

    if (road.length > 1) {
      mapCtx.lineJoin = "round";
      mapCtx.lineCap = "round";

      mapCtx.beginPath();
      road.forEach((p, i) => { if (i === 0) mapCtx.moveTo(p.x, p.y); else mapCtx.lineTo(p.x, p.y); });
      mapCtx.strokeStyle = "rgba(0,0,0,.85)";
      mapCtx.lineWidth = Math.max(7, ROAD_HALF_WIDTH * 2 * ppm + 3.5);
      mapCtx.stroke();

      mapCtx.beginPath();
      road.forEach((p, i) => { if (i === 0) mapCtx.moveTo(p.x, p.y); else mapCtx.lineTo(p.x, p.y); });
      mapCtx.strokeStyle = "#e8eef2";
      mapCtx.lineWidth = Math.max(4.5, ROAD_HALF_WIDTH * 2 * ppm);
      mapCtx.stroke();
    }

    if (is2P && other) {
      const op = trackPosition(other.dist, other.lat);
      const oMap = toMap(op.x, op.y);
      const odx = oMap.x - playerX;
      const ody = oMap.y - playerY;
      if (odx * odx + ody * ody < R * R) {
        mapCtx.fillStyle = other.color;
        mapCtx.strokeStyle = "rgba(0,0,0,.8)";
        mapCtx.lineWidth = 1.5;
        mapCtx.beginPath();
        mapCtx.arc(oMap.x, oMap.y, 4.5, 0, Math.PI * 2);
        mapCtx.fill();
        mapCtx.stroke();
      }
    } else if (race.mode === "single" && !race.solo) {
      const rp = trackPosition(race.rivalDistance, race.rivalLateral);
      const rMap = toMap(rp.x, rp.y);
      const rdx = rMap.x - playerX;
      const rdy = rMap.y - playerY;
      if (rdx * rdx + rdy * rdy < R * R) {
        mapCtx.fillStyle = "#ff4545";
        mapCtx.strokeStyle = "rgba(0,0,0,.8)";
        mapCtx.lineWidth = 1.5;
        mapCtx.beginPath();
        mapCtx.arc(rMap.x, rMap.y, 4.5, 0, Math.PI * 2);
        mapCtx.fill();
        mapCtx.stroke();
      }
    }

    if (courseLength - playerDist < zoom.ahead + 20 && race.mode !== "endless") {
      const f = trackPosition(courseLength, 0);
      const right = trackRight(f);
      const a = toMap(f.x + right.x * ROAD_HALF_WIDTH, f.y + right.y * ROAD_HALF_WIDTH);
      const b = toMap(f.x - right.x * ROAD_HALF_WIDTH, f.y - right.y * ROAD_HALF_WIDTH);
      mapCtx.strokeStyle = "#ffd34e";
      mapCtx.lineWidth = 4;
      mapCtx.beginPath();
      mapCtx.moveTo(a.x, a.y);
      mapCtx.lineTo(b.x, b.y);
      mapCtx.stroke();
    }

    mapCtx.restore();

    mapCtx.save();
    mapCtx.shadowColor = selfGlow;
    mapCtx.shadowBlur = 9;
    mapCtx.strokeStyle = ringColor;
    mapCtx.lineWidth = 3;
    mapCtx.beginPath();
    mapCtx.arc(cx, cy, R, 0, Math.PI * 2);
    mapCtx.stroke();
    mapCtx.restore();

    const remaining = courseLength - playerDist;
    mapCtx.textAlign = "center";
    mapCtx.font = (small ? "bold 9px" : "bold 11px") + " Orbitron, Arial, sans-serif";
    mapCtx.fillStyle = "#cfe9ff";
    mapCtx.fillText(
      race.mode === "endless"
        ? Math.floor(playerDist) + " M"
        : remaining > 0
          ? (small ? (remaining / 1000).toFixed(1) + " KM" : "REMAINING " + (remaining / 1000).toFixed(1) + " KM")
          : "FINISH",
      cx,
      cy - R + (small ? 20 : 24)
    );

    if (!small) {
      mapCtx.font = "10px Orbitron, Arial, sans-serif";
      mapCtx.fillStyle = "rgba(207,233,255,.75)";
      mapCtx.fillText(currentCourse().name, cx, cy + R - 12);
    }

    mapCtx.save();
    mapCtx.shadowColor = selfGlow;
    mapCtx.shadowBlur = 10;
    mapCtx.fillStyle = selfGlow.replace(".9)", ".45)");
    mapCtx.beginPath();
    mapCtx.arc(playerX, playerY, 7.5, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.fillStyle = "#ffffff";
    mapCtx.beginPath();
    mapCtx.arc(playerX, playerY, 3.4, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.restore();
  }

  // ---------------------------------------------------------
  // CORNER WARNING SIGN — red diamond, white arrow
  // ---------------------------------------------------------

  function cornerAheadFor(fromDist) {
    let best = null;
    for (let d = fromDist + 20; d <= fromDist + 120; d += 6) {
      const c = getTrackCurvature(d);
      const abs = Math.abs(c);
      if (abs < 0.033) continue;
      if (!best || abs > Math.abs(best.c)) {
        best = { c, dist: d - fromDist, sev: 3 };
      }
    }
    return best;
  }

  function updateCornerSignState(state, fromDist) {
    const ahead = cornerAheadFor(fromDist);
    if (ahead && ahead.dist > 8) {
      const dir = ahead.c > 0 ? 1 : -1;
      if (!state) {
        return { dir, sev: 3, until: race.elapsed + 1.2 };
      }
      state.dir = dir;
      state.until = race.elapsed + 0.35;
      return state;
    }
    if (state && race.elapsed > state.until) return null;
    return state;
  }

  function updateCornerSign() {
    race.cornerSign = updateCornerSignState(race.cornerSign, race.distance);
    if (race.mode === "2p") {
      race.cornerSignP2 = updateCornerSignState(race.cornerSignP2, race.p2.distance);
    }
  }

  function drawCornerSign(view = "full") {
    const isSplit = view === "left" || view === "right";
    const sign = view === "right" ? race.cornerSignP2 : race.cornerSign;
    if (!sign) return;

    const sev = sign.sev;
    const alpha = 1;
    const pulse = 0.82 + 0.18 * Math.sin(race.elapsed * 5.5);

    const cx = view === "left" ? W * 0.25 : view === "right" ? W * 0.75 : W / 2;
    const cy = isSplit ? 118 : 158;
    const scale = isSplit ? 0.62 : 1;
    const size = (27 + sev * 5) * scale;

    ctx.save();
    ctx.globalAlpha = alpha * pulse;
    ctx.translate(cx, cy);
    if (isSplit) ctx.scale(scale, scale);
    ctx.rotate(Math.PI / 4);

    ctx.shadowColor = "rgba(255,45,45,.95)";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#c81e1e";
    ctx.fillRect(-size, -size, size * 2, size * 2);

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.strokeRect(-size + 6, -size + 6, (size - 6) * 2, (size - 6) * 2);

    ctx.rotate(-Math.PI / 4);

    const dir = sign.dir;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#ffffff";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (sev < 3) {
      ctx.beginPath();
      ctx.moveTo(dir * 24, 0);
      ctx.lineTo(dir * 6, -13);
      ctx.lineTo(dir * 6, 13);
      ctx.closePath();
      ctx.fill();

      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-dir * 16, 0);
      ctx.lineTo(dir * 8, 0);
      ctx.stroke();

    } else {
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-dir * 11, 21);
      ctx.lineTo(-dir * 11, -3);
      ctx.quadraticCurveTo(-dir * 11, -19, 0, -19);
      ctx.quadraticCurveTo(dir * 11, -19, dir * 11, -3);
      ctx.lineTo(dir * 11, 9);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(dir * 11, 24);
      ctx.lineTo(dir * 11 - 9, 9);
      ctx.lineTo(dir * 11 + 9, 9);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // ---------------------------------------------------------
  // GAUGES — Initial D Arcade style tach, gear, speed
  // ---------------------------------------------------------

  function gaugePoint(cx, cy, deg, r) {
    const rad = deg * Math.PI / 180;
    return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
  }

  function drawGauges() {
    if (race.mode === "2p") return;

    const cx = W - 116;
    const cy = H - 110;
    const R = 88;

    const a0 = 210;
    const sweep = 250;
    const degOf = rpm => a0 + sweep * clamp(rpm / 9000, 0, 1);

    ctx.save();

    ctx.fillStyle = "rgba(0,0,0,.4)";
    ctx.beginPath();
    ctx.arc(cx + 3, cy + 5, R + 5, 0, Math.PI * 2);
    ctx.fill();

    const face = ctx.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
    face.addColorStop(0, "#f5f7f9");
    face.addColorStop(1, "#c3c9cf");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = face;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#17191d";
    ctx.stroke();

    const redStart = degOf(7600);
    const redEnd = degOf(9000);
    ctx.beginPath();
    ctx.arc(cx, cy, R - 10, (redStart - 90) * Math.PI / 180, (redEnd - 90) * Math.PI / 180);
    ctx.strokeStyle = "#d21f1f";
    ctx.lineWidth = 8;
    ctx.stroke();

    for (let k = 0; k <= 18; k++) {
      const rpm = k * 500;
      const deg = degOf(rpm);
      const major = k % 2 === 0;
      const p1 = gaugePoint(cx, cy, deg, R - 16);
      const p2 = gaugePoint(cx, cy, deg, major ? R - 27 : R - 23);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = "#191b1e";
      ctx.lineWidth = major ? 3 : 1.5;
      ctx.stroke();

      if (major) {
        const p3 = gaugePoint(cx, cy, deg, R - 39);
        ctx.fillStyle = "#191b1e";
        ctx.font = "bold 13px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(k / 2), p3.x, p3.y);
      }
    }

    ctx.font = "9px Orbitron, Arial, sans-serif";
    ctx.fillStyle = "#5a6067";
    ctx.textAlign = "center";
    ctx.fillText("RPM x1000", cx, cy + R * 0.42);

    ctx.font = "11px Orbitron, Arial, sans-serif";
    ctx.fillStyle = "#8a9096";
    ctx.fillText("AT", cx - 34, cy + 26);

    ctx.fillStyle = "#19c2f0";
    ctx.font = "bold 44px Orbitron, Arial, sans-serif";
    ctx.fillText(String(race.gear), cx - 34, cy - 8);

    const needleDeg = degOf(race.rpm);
    const tail = gaugePoint(cx, cy, needleDeg, -14);
    const tip = gaugePoint(cx, cy, needleDeg, R - 20);

    ctx.strokeStyle = "#ff7a00";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    const tipIn = gaugePoint(cx, cy, needleDeg, R - 34);
    ctx.strokeStyle = "#e01f1f";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tipIn.x, tipIn.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fillStyle = "#1c1e22";
    ctx.fill();
    ctx.strokeStyle = "#ff7a00";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const boxW = 92;
    const boxH = 36;
    const boxX = cx + 10;
    const boxY = cy + 34;

    ctx.fillStyle = "rgba(10,14,20,.94)";
    ctx.strokeStyle = "#3a4048";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 5);
    else ctx.rect(boxX, boxY, boxW, boxH);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 25px Orbitron, Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(Math.round(displaySpeed(race.speed))), boxX + boxW - 30, boxY + boxH / 2 + 1);

    ctx.font = "9px Orbitron, Arial, sans-serif";
    ctx.fillStyle = "#9aa1a8";
    ctx.textAlign = "left";
    ctx.fillText(speedUnitLabel().toLowerCase(), boxX + boxW - 25, boxY + boxH / 2 + 1);

    if (gfxLevel() >= 1 && race.rpm > 7600 && race.mode !== "2p") {
      ctx.strokeStyle = `rgba(255,45,45,${0.2 + 0.15 * Math.sin(race.elapsed * 14)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawParticles() {
    race.particles.forEach(p => {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      if (p.ripple) {
        ctx.strokeStyle = `rgba(${p.color || "220,235,245"},${alpha * 0.4})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2 + (1 - alpha) * 12, 0, Math.PI * 2);
        ctx.stroke();
        return;
      }
      const rgb = p.color || "215,215,215";
      ctx.fillStyle = `rgba(${rgb},${alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 0.6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawWeather() {
    if (race.weather === "rain") {
      ctx.strokeStyle = "rgba(210,225,240,.4)";
      ctx.lineWidth = 1.2;
      race.weatherParticles.forEach(p => {
        if (p.color) return;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.drift * 0.04, p.y + p.size);
        ctx.stroke();
      });
      ctx.fillStyle = "rgba(20,30,40,.10)";
      ctx.fillRect(0, 0, W, H);
    }

    race.weatherParticles.forEach(p => {
      const isRain = race.weather === "rain" && !p.color;
      const isSnow = race.weather === "snow" && !p.color;
      if (isRain) return;
      if (isSnow) {
        ctx.fillStyle = "rgba(255,255,255,.8)";
      } else {
        ctx.fillStyle = `rgba(${p.color || "255,255,255"},.75)`;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawFog(camera) {
    if (gfxLevel() < 1) return;
    const weatherBoost = race.weather === "rain" ? 1.35 : race.weather === "snow" ? 1.2 : 1;
    race.fogBanks.forEach(bank => {
      const gap = bank.distance - race.distance;
      if (gap < -35 || gap > 115) return;
      const position = trackPosition(bank.distance, bank.lateral);
      const p = worldToScreen(position.x, position.y, camera);
      const radius = bank.radius * PIXELS_PER_METER;
      const gradient = ctx.createRadialGradient(p.x, p.y, radius * 0.1, p.x, p.y, radius);
      gradient.addColorStop(0, `rgba(205,220,235,${bank.alpha * weatherBoost})`);
      gradient.addColorStop(1, "rgba(205,220,235,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawLighting() {
    if (gfxLevel() < 1) return;
    if (race.timeOfDay === "dusk") {
      ctx.fillStyle = "rgba(255,120,40,.10)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(20,10,40,.22)";
      ctx.fillRect(0, 0, W, H);
    }
    if (race.timeOfDay === "night") {
      ctx.fillStyle = "rgba(8,12,34,.38)";
      ctx.fillRect(0, 0, W, H);
    }
    const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,.38)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    if (gfxLevel() >= 2 && race.speed > 140 && race.mode !== "2p") {
      const pulse = 0.035 + 0.02 * Math.sin(race.elapsed * 9);
      ctx.fillStyle = `rgba(255,140,60,${pulse})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawSpeedEffects() {
    if (race.speed < 75) return;
    const ultra = gfxLevel() >= 2;
    const intensity = clamp((race.speed - 75) / 100, 0, 1) + (ultra ? 0.08 : 0);
    ctx.strokeStyle = `rgba(255,255,255,${intensity * 0.25})`;
    ctx.lineWidth = 2;
    const count = Math.round((9 + intensity * 15) * (ultra ? 2.2 : 1));
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.5 ? 1 : -1;
      const x = side === 1 ? random(0, 115) : random(W - 115, W);
      const y = random(0, H);
      const length = random(14, 48) * intensity;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - side * 5, y + length);
      ctx.stroke();
    }
  }

  function drawPlayerNameTags() {
    const camera = getCamera();
    const pos1 = trackPosition(race.distance, race.lateral);
    const s1 = worldToScreen(pos1.x, pos1.y, camera);
    const pos2 = trackPosition(race.p2.distance, race.p2.lateral);
    const s2 = worldToScreen(pos2.x, pos2.y, camera);
    ctx.save();
    ctx.font = "10px Orbitron, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "#7fd4ff";
    ctx.fillText("P1", s1.x, s1.y - 34);
    ctx.fillStyle = "#8ef0a8";
    ctx.fillText("P2", s2.x, s2.y - 34);
    ctx.restore();
  }

  function drawRace2PSplit() {
    [["left", 0], ["right", W / 2]].forEach(([view, x0]) => {
      raceView = view;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, W / 2, H);
      ctx.clip();
      const shake = race.shake * (data.settings.shake ?? 1);
      if (shake > 0) {
        ctx.translate(random(-shake, shake), random(-shake, shake));
      }
      drawBackground();
      drawScenery();
      drawRoad();
      drawTireMarks();
      drawCars();
      drawFog(getCamera());
      drawParticles();
      drawSpeedEffects();
      drawWeather();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, W / 2, H);
      ctx.clip();
      drawPlayerNameTags();
      drawCornerSign(view);
      ctx.restore();
    });
    raceView = "full";
    drawLighting();

    ctx.fillStyle = "rgba(235,240,245,.9)";
    ctx.fillRect(W / 2 - 1.5, 0, 3, H);
    ctx.font = "bold 12px Orbitron, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#7fd4ff";
    ctx.fillText("P1 · WASD", W * 0.25, 24);
    ctx.fillStyle = "#8ef0a8";
    ctx.fillText("P2 · ARROWS", W * 0.75, 24);

    drawMiniMap("left");
    drawMiniMap("right");
  }

  function drawRace() {
    if (race.mode === "2p") {
      drawRace2PSplit();
      return;
    }
    raceView = "full";
    ctx.save();
    const shake = race.shake * (data.settings.shake ?? 1);
    if (shake > 0) {
      ctx.translate(random(-shake, shake), random(-shake, shake));
    }
    drawBackground();
    drawScenery();
    drawRoad();
    drawTireMarks();
    drawCars();
    drawFog(getCamera());
    drawParticles();
    drawSpeedEffects();
    drawScreams();
    drawWeather();
    ctx.restore();
    drawLighting();
    drawCornerSign();
    drawGauges();
    drawMiniMap();
  }

  // ---------------------------------------------------------
  // HUD UPDATE (SINGLE PLAYER + SOLO MODES)
  // ---------------------------------------------------------

  function updateRaceHUD() {
    const effMax = race.effectiveMax || currentCar().speed;
    const bands = [0, 0.14, 0.28, 0.44, 0.62, 0.81, 1.01];
    let gear = 1;
    if (data.settings.transmission === "manual" && race.mode !== "2p") {
      gear = race.manualGear || 1;
    } else {
      for (let i = 1; i < bands.length - 1; i++) {
        if (race.speed >= bands[i] * effMax) gear = i + 1;
      }
    }
    race.gear = Math.min(6, gear);
    const lower = bands[race.gear - 1] * effMax;
    const upper = bands[race.gear] * effMax;
    const gearProgress = clamp((race.speed - lower) / Math.max(1, upper - lower), 0, 1);

    const nowMs = performance.now();
    const hudDt = race.lastHudNow ? Math.min(0.05, Math.max(0.001, (nowMs - race.lastHudNow) / 1000)) : 0.016;
    race.lastHudNow = nowMs;
    const targetRpm = 900 + gearProgress * 7400;
    const throttle = race.keys.KeyW || race.keys.ArrowUp;
    if (targetRpm > race.rpm) {
      race.rpm = Math.min(targetRpm, race.rpm + (throttle ? 6200 : 3400) * hudDt);
    } else {
      race.rpm = Math.max(targetRpm, race.rpm - 5200 * hudDt);
    }

    if (race.gear !== race.lastGear) {
      if (race.gear > race.lastGear && gfxLevel() >= 2 && race.countdown <= 0 && race.mode !== "2p") {
        spawnGearFlames();
      }
      race.lastGear = race.gear;
    }

    hudText("hud-drift-score", Math.floor(race.score).toLocaleString());
    hudText("hud-combo", race.combo.toFixed(1) + "x COMBO");
    const hudHasTurbo = !!(CARS[data.selectedCar]?.stockTurbo || (upgradesFor(data.selectedCar).turbo > 0));
    hudText("hud-drift-status", race.drifting ? "DRIFTING" : race.boosting ? "BOOSTING" : "READY");
    hudText("hud-boost-number", hudHasTurbo ? Math.round(race.boost) + "%" : "NO TURBO");
    hudWidth("hud-boost-fill", race.boost);

    hudText("hud-race-time", formatTime(race.elapsed));

    if (race.mode === "endless") {
      hudText("hud-section-time", "BEST " + Math.floor(data.endlessBest.dist) + " M");
    } else {
      hudText("hud-section-time", "SECTION " + (race.section + 1) + " · " + formatTime(race.sectionTime));
    }

    const courseLength = currentCourse().length;
    const progress = clamp(race.distance / courseLength * 100, 0, 100);
    hudWidth("hud-progress", race.mode === "endless" ? 0 : progress);
    hudText("hud-lap-distance", race.mode === "endless" ? Math.floor(race.distance) + " M" : Math.round(progress) + "%");

    if (race.solo || race.mode === "endless") {
      hudText("hud-gap", race.mode === "endless" ? "RUN" : "SOLO");
      hudText("hud-position", "—");
      hudText("race-position", "—");
      const advantage = $("hud-advantage-fill");
      if (advantage) advantage.style.width = "0%";
    } else {
      const gap = race.distance - race.rivalDistance;
      const gapAmount = Math.min(50, Math.abs(gap) / 6);
      const advantage = $("hud-advantage-fill");
      if (advantage) {
        advantage.style.width = gapAmount + "%";
        advantage.classList.toggle("player-ahead", gap >= 0);
      }
      hudText("hud-gap", Math.abs(gap) < 5 ? "EVEN" : Math.abs(Math.round(gap)) + "m");
      hudText("hud-position", gap >= 0 ? "1ST" : "2ND");
      hudText("race-position", gap >= 0 ? "1ST" : "2ND");
    }

    let message = "";
    if (race.resumeCountdown !== null) {
      message = String(race.resumeCountdown);
    } else if (race.countdown > 0) {
      if (race.intro?.pending && race.countdown >= 2) {
        message = race.intro.text;
      } else {
        message = String(race.countdown);
        if (race.countdown < 2 && race.intro) race.intro.pending = false;
      }
    } else if (race.paused) {
      message = "PAUSED";
    } else if (race.messageTimer > 0 && race.lastMessage) {
      message = race.lastMessage;
    }
    hudText("hud-message", message);
  }

  // ---------------------------------------------------------
  // HUD UPDATE (TWO PLAYER)
  // ---------------------------------------------------------

  function updateRaceHUD2P() {
    hudText("hud-speed-p1", Math.round(displaySpeed(race.speed)));
    hudText("hud-speed-p2", Math.round(displaySpeed(race.p2.speed)));
    hudText("hud-race-time", formatTime(race.elapsed));
    hudText("hud-section-time", "SECTION " + (race.section + 1) + " · " + formatTime(race.sectionTime));

    const gap = race.distance - race.p2.distance;
    const gapAmount = Math.min(50, Math.abs(gap) / 6);
    const advantage = $("hud-advantage-fill");
    if (advantage) {
      advantage.style.width = gapAmount + "%";
      advantage.classList.toggle("player-ahead", gap >= 0);
    }

    hudText("hud-gap", Math.abs(gap) < 5 ? "EVEN" : Math.abs(Math.round(gap)) + "m");
    const leader = gap >= 0 ? "P1" : "P2";
    hudText("hud-position", leader);
    hudText("hud-leader", race.chase
      ? (race.chase.chaser === "p1" ? "P1 CHASES" : "P2 CHASES")
      : leader);
    hudText("race-position", leader);

    const courseLength = raceCourseLength();
    const progress = clamp(Math.max(race.distance, race.p2.distance) / courseLength * 100, 0, 100);
    hudWidth("hud-progress", progress);
    hudText("hud-lap-distance", Math.round(progress) + "%");

    const vignette = $("sudden-death-vignette");
    if (vignette) {
      const nearEnd = courseLength - Math.max(race.distance, race.p2.distance) < 500;
      const closeRace = Math.abs(gap) < 15;
      vignette.classList.toggle("active", nearEnd && closeRace && !race.paused);
    }

    let message = "";
    if (race.resumeCountdown !== null) {
      message = String(race.resumeCountdown);
    } else if (race.countdown > 0) {
      message = String(race.countdown);
    } else if (race.paused) {
      message = "PAUSED";
    } else if (race.messageTimer > 0 && race.lastMessage) {
      message = race.lastMessage;
    }
    hudText("hud-message", message);
  }

  // ---------------------------------------------------------
  // COUNTDOWN
  // ---------------------------------------------------------

  function updateStartCountdown(dt) {
    race.countdownTimer -= dt;
    while (race.countdownTimer <= 0 && race.countdown > 0) {
      race.countdown--;
      race.countdownTimer += 1;
    }

    if (race.countdown <= 0) {
      race.countdown = 0;
      race.messageTimer = 0.9;
      race.lastMessage = "GO!";

      if (race.startLinePending && race.mode === "single" && !race.practice) {
        sayRival(race.startLinePending, 3.2);
        race.startLinePending = null;
        race.dialogCooldown = 6;
      }
    }

    updateActiveHUD();
  }

  function updateResumeCountdown(dt) {
    race.resumeCountdownTimer -= dt;
    while (race.resumeCountdownTimer <= 0 && race.resumeCountdown !== null) {
      race.resumeCountdown--;
      race.resumeCountdownTimer += 1;
      if (race.resumeCountdown <= 0) {
        race.resumeCountdown = null;
        race.paused = false;
        race.messageTimer = 0.9;
        race.lastMessage = "GO!";
        break;
      }
    }
    updateActiveHUD();
  }

  // ---------------------------------------------------------
  // RACE FINISH
  // ---------------------------------------------------------

  function finishRace() {
    if (race.mode === "2p") {
      finishRace2P();
      return;
    }
    if (race.finished) return;

    race.finished = true;
    race.active = false;
    race.paused = false;
    race.resumeCountdown = null;

    if (pauseOverlay) pauseOverlay.style.display = "none";

    const course = currentCourse();
    const rival = race.mode === "single" && !race.practice ? currentRival() : null;
    const recordResult = race.mode === "endless" ? null : updateRecord(course.id, race.elapsed, race.score);

    let won = false;
    let reward = 0;
    let repChange = 0;

    if (rival) {
      won = race.winner === "player" || (!race.winner && race.distance >= race.rivalDistance);
      const tierMul = 1 + (race.rivalTier - 1) * 0.15;
      const carPerk = CARS[data.selectedCar]?.perk;
      reward = won
        ? Math.floor((rival.reward * 0.45 + race.score * 0.005) * tierMul * (1 + (carPerk?.money || 0)))
        : Math.floor(80 + race.score * 0.003);
      addMoney(reward);

      repChange = won
        ? Math.floor((rival.reward * 0.3 * tierMul + race.score * 0.002) * (1 + (carPerk?.rep || 0)))
        : 40;
      addReputation(repChange);

      if (won) {
        if (!hasDefeated(rival.id)) data.defeatedRivals.push(rival.id);
        data.defeatedTier[rival.id] = Math.max(data.defeatedTier[rival.id] || 0, race.rivalTier);
        data.totalWins++;
        if (race.weather === "rain") data.flagRainWin = true;
        if (currentSeason() === "winter") data.flagSnowWin = true;
        if (race.railHits === 0) data.flagCleanWin = true;
        if (data.settings.transmission === "manual") data.flagManualWin = true;
      }

      if (!data.completedCourses.includes(course.id) && won) {
        data.completedCourses.push(course.id);
      }
    } else if (race.practice) {
      updateMedals(course.id, null, race.score, race.railHits === 0);
    }

    if (race.practice && race.ghostSamples.length > 20) {
      const key = course.id + ":" + data.selectedCar;
      const previous = data.ghosts[key];
      if (!previous || race.elapsed < previous.time) {
        data.ghosts[key] = { time: race.elapsed, carId: data.selectedCar, samples: race.ghostSamples };
      }
    }

    let taRank = null;
    let driftMedalResult = null;

    if (race.mode === "timeattack") {
      if (!data.timeAttack[course.id]) data.timeAttack[course.id] = [];
      const board = data.timeAttack[course.id];
      board.push({ t: race.elapsed, car: data.selectedCar });
      board.sort((a, b) => a.t - b.t);
      taRank = board.findIndex(e => e.t === race.elapsed) + 1;
      data.timeAttack[course.id] = board.slice(0, 8);
      if (race.ghostSamples.length > 20) {
        const key = course.id + ":" + data.selectedCar;
        const previous = data.ghosts[key];
        if (!previous || race.elapsed < previous.time) {
          data.ghosts[key] = { time: race.elapsed, carId: data.selectedCar, samples: race.ghostSamples };
        }
      }
    }

    if (race.mode === "drift") {
      const medal = driftMedal(course, race.score);
      driftMedalResult = medal;
      if (!data.medals[course.id]) data.medals[course.id] = {};
      if (medal > (data.medals[course.id].drift || 0)) data.medals[course.id].drift = medal;
    }

    if (rival && won) {
      updateMedals(course.id, race.elapsed, null, race.railHits === 0);
    }

    if (race.mode !== "endless") {
      data.totalDriftPoints += race.practice ? 0 : Math.floor(race.score * 0.05);
      data.stats.km += course.length;
    }

    checkBadges();
    ensureCourseUnlocks();
    saveGame();

    lastResult = {
      mode: race.mode,
      practice: race.practice,
      won,
      reward,
      repChange,
      time: race.elapsed,
      score: race.score,
      record: recordResult,
      taRank,
      driftMedal: driftMedalResult,
      badges: race.newBadges.slice(),
      againMode: race.mode !== "single" ? race.mode : null,
      rivalName: rival ? rival.name : null,
      buntaGift: false,
      shinjiGift: false
    };

    data.flagRainWin = false;
    data.flagSnowWin = false;
    data.flagCleanWin = false;
    data.flagManualWin = false;

    showResults();
  }

  function finishRace2P() {
    if (race.finished) return;
    race.finished = true;
    race.active = false;
    race.paused = false;
    race.resumeCountdown = null;
    if (pauseOverlay) pauseOverlay.style.display = "none";
    data.stats.km += raceCourseLength();
    saveGame();
    lastResult = {
      mode: "2p",
      winner: race.winner || "p1",
      time: race.elapsed,
      gap: Math.abs(race.distance - race.p2.distance),
      topSpeedP1: Math.round(race.topSpeedP1 || 0),
      topSpeedP2: Math.round(race.topSpeedP2 || 0),
      chase: !!race.chase,
      chaseChaser: race.chase ? race.chase.chaser : null
    };
    if (twopSetting("ghosts") && (race.ghostSamplesP1?.length || 0) > 20) {
      const winnerSamples = lastResult.winner === "p1" ? race.ghostSamplesP1 : race.ghostSamplesP2;
      last2PGhost = {
        course: currentCourse().id,
        carId: lastResult.winner === "p1" ? race.p1CarId : race.p2CarId,
        samples: winnerSamples,
        time: race.elapsed
      };
    }
    showResults();
  }

  function finishEndless() {
    if (race.finished) return;
    race.finished = true;
    race.active = false;
    race.paused = false;
    race.resumeCountdown = null;
    if (pauseOverlay) pauseOverlay.style.display = "none";

    const dist = Math.floor(race.distance);
    const newBest = dist > (data.endlessBest.dist || 0);
    if (newBest) {
      data.endlessBest = { dist, car: data.selectedCar };
    }
    data.stats.km += dist;
    data.totalDriftPoints += Math.floor(race.score * 0.05);
    let trafficReward = 0;
    if (data.settings.traffic) {
      if (dist >= 3000) {
        data.endlessTrafficBest = Math.max(data.endlessTrafficBest || 0, dist);
      }
      trafficReward = Math.floor(dist * 0.35);
      if (trafficReward > 0) addMoney(trafficReward);
    }
    checkBadges();
    saveGame();

    lastResult = {
      mode: "endless",
      dist,
      newBest,
      car: data.selectedCar,
      time: race.elapsed,
      reward: trafficReward
    };
    showResults();
  }

  function celebrateConfetti() {
    if (confettiRunning) return;
    const confettiCanvas = document.createElement("canvas");
    confettiCanvas.id = "touge-confetti";
    confettiCanvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;";
    confettiCanvas.width = window.innerWidth || W;
    confettiCanvas.height = window.innerHeight || H;
    (document.body || document.head).appendChild(confettiCanvas);
    const cctx = confettiCanvas.getContext("2d");
    const colors = ["#ff8500", "#ffd000", "#35c8ff", "#35d06a", "#ff4545", "#c95bff", "#ffffff"];
    const pieces = [];
    for (let i = 0; i < 130; i++) {
      pieces.push({
        x: random(0, confettiCanvas.width),
        y: random(-confettiCanvas.height * 0.6, 0),
        vx: random(-40, 40),
        vy: random(70, 190),
        rot: random(0, 6.28),
        vr: random(-5, 5),
        w: random(4, 9),
        h: random(6, 14),
        color: colors[i % colors.length],
        sway: random(0, 6.28)
      });
    }
    confettiRunning = true;
    let last = performance.now();
    let age = 0;
    function step(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      age += dt;
      cctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      let alive = 0;
      const fade = clamp(1.4 - age / 4.5, 0, 1);
      pieces.forEach(p => {
        p.sway += dt * 3;
        p.x += (p.vx + Math.sin(p.sway) * 32) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.y < confettiCanvas.height + 20 && fade > 0) alive++;
        cctx.save();
        cctx.translate(p.x, p.y);
        cctx.rotate(p.rot);
        cctx.globalAlpha = fade;
        cctx.fillStyle = p.color;
        cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        cctx.restore();
      });
      if (alive > 0 && age < 6) {
        requestAnimationFrame(step);
      } else {
        confettiCanvas.remove();
        confettiRunning = false;
      }
    }
    requestAnimationFrame(step);
  }

  function showResults() {
    showScreen("result-screen");

    const mode = lastResult.mode;
    const isTwoPlayer = mode === "2p";
    const isEndless = mode === "endless";

    let title = "VICTORY!";
    let subtitle = "";

    if (isTwoPlayer) {
      title = lastResult.winner === "p1" ? "PLAYER 1 WINS!" : "PLAYER 2 WINS!";
      subtitle = "Play again and settle it for good.";
    } else if (isEndless) {
      title = lastResult.newBest ? "NEW ENDLESS RECORD!" : "RUN COMPLETE";
      subtitle = `${lastResult.dist} M downhill in the ${CARS[lastResult.car]?.shortName || "car"}. Record: ${Math.floor(data.endlessBest.dist)} M.`;
    } else if (mode === "timeattack") {
      title = lastResult.taRank === 1 ? "TOP OF THE BOARD!" : "TIME ATTACK";
      subtitle = `#${lastResult.taRank} all-time on ${currentCourse().name}.`;
    } else if (mode === "drift") {
      const medal = lastResult.driftMedal;
      title = medal === 3 ? "GOLD MEDAL DRIFT!" : medal === 2 ? "SILVER MEDAL DRIFT" : medal === 1 ? "BRONZE MEDAL DRIFT" : "DRIFT TRIAL";
      subtitle = `${Math.floor(lastResult.score).toLocaleString()} drift points — ${MEDAL_NAMES[medal] || "no medal"}. Beat it for gold.`;
    } else if (lastResult.practice) {
      title = "PRACTICE COMPLETE";
      subtitle = "Solo run on " + currentCourse().name;
    } else if (lastResult.won) {
      title = "VICTORY!";
      subtitle = currentRival().dialogue?.lose || "You defeated " + currentRival().name;
    } else {
      title = "RACE FINISHED";
      subtitle = currentRival().dialogue?.win || "Keep practicing and try again.";
    }

    const celebrate = isTwoPlayer ||
      (isEndless && lastResult.newBest) ||
      lastResult.won ||
      lastResult.badges?.length ||
      lastResult.taRank === 1 ||
      lastResult.driftMedal === 3;
    if (celebrate) celebrateConfetti();

    if ($("result-title")) $("result-title").textContent = title;
    if ($("result-subtitle")) $("result-subtitle").textContent = subtitle;

    let podium = $("result-podium");
    if (isTwoPlayer) {
      if (!podium) {
        podium = document.createElement("div");
        podium.id = "result-podium";
        const content = document.querySelector(".result-content");
        if (content) content.insertBefore(podium, $("result-time")?.parentNode || content.firstChild);
      }
      const w = lastResult.winner === "p1" ? "p1" : "p2";
      const l = w === "p1" ? "p2" : "p1";
      const carW = CARS[w === "p1" ? race.p1CarId : race.p2CarId] || CARS.ae86;
      const carL = CARS[l === "p1" ? race.p1CarId : race.p2CarId] || CARS.s13;
      const chaseNote = lastResult.chase
        ? (lastResult.winner === lastResult.chaseChaser ? "THE CHASER CAUGHT THEM." : "THE LEADER HELD THEM OFF.")
        : `WINNING MARGIN: ${lastResult.gap < 1 ? "PHOTO FINISH" : Math.round(lastResult.gap) + " M"}`;
      podium.innerHTML = `
        <div class="podium-banner">
          <div class="podium-stripe"></div>
          <h2 class="podium-title">${w === "p1" ? "PLAYER 1" : "PLAYER 2"} <em>WINS</em></h2>
          <p class="podium-sub">${chaseNote} · ${formatTime(lastResult.time)}</p>
        </div>
        <div class="podium-cars">
          <div class="podium-card ${w === "p1" ? "winner" : ""}">
            <span class="podium-tag">P1 ${w === "p1" ? "· WINNER" : ""}</span>
            <img id="podium-car-p1" alt="${carW.shortName}">
            <span class="podium-car-name">${w === "p1" ? carW.shortName : carL.shortName}</span>
            <span class="podium-stat">TOP SPEED ${w === "p1" ? lastResult.topSpeedP1 : lastResult.topSpeedP1} ${speedUnitLabel()}</span>
          </div>
          <div class="podium-vs">VS</div>
          <div class="podium-card ${w === "p2" ? "winner" : ""}">
            <span class="podium-tag">P2 ${w === "p2" ? "· WINNER" : ""}</span>
            <img id="podium-car-p2" alt="${carL.shortName}">
            <span class="podium-car-name">${w === "p2" ? carW.shortName : carL.shortName}</span>
            <span class="podium-stat">TOP SPEED ${w === "p2" ? lastResult.topSpeedP2 : lastResult.topSpeedP2} ${speedUnitLabel()}</span>
          </div>
        </div>`;
      const p1img = $("podium-car-p1");
      const p2img = $("podium-car-p2");
      if (p1img) setCarPortrait(p1img, (CARS[race.p1CarId] || CARS.ae86).model, getCarColor(CARS[race.p1CarId] || CARS.ae86));
      if (p2img) setCarPortrait(p2img, (CARS[race.p2CarId] || CARS.s13).model, getCarColor(CARS[race.p2CarId] || CARS.s13));
    } else if (podium) {
      podium.remove();
    }

    let ghostBtn = $("result-ghost-btn");
    if (isTwoPlayer && last2PGhost && last2PGhost.course === data.selectedCourse) {
      if (!ghostBtn) {
        ghostBtn = document.createElement("button");
        ghostBtn.id = "result-ghost-btn";
        ghostBtn.className = "secondary-button";
        ghostBtn.style.maxWidth = "340px";
        ghostBtn.style.width = "100%";
        const cont = $("continue-btn");
        if (cont) cont.insertAdjacentElement("beforebegin", ghostBtn);
      }
      ghostBtn.textContent = `RACE THE WINNER'S GHOST · ${formatTime(last2PGhost.time)}`;
      ghostBtn.style.display = "block";
    } else if (ghostBtn) {
      ghostBtn.remove();
    }

    if ($("result-time")) {
      $("result-time").textContent = isEndless ? lastResult.dist + " M" : formatTime(lastResult.time);
    }
    if ($("result-score")) {
      $("result-score").textContent = isTwoPlayer || isEndless ? "—" : Math.floor(lastResult.score).toLocaleString();
    }
    if ($("result-money")) {
      const noMoney = isTwoPlayer || lastResult.practice || mode === "timeattack" || mode === "drift" || !lastResult.reward;
      $("result-money").textContent = noMoney ? "—" : moneyText(lastResult.reward);
    }

    let giftPanel = $("result-gift");
    if (giftPanel) giftPanel.remove();

    let repLine = $("result-rep-line");
    if (!isTwoPlayer && !isEndless && !lastResult.practice && lastResult.repChange) {
      if (!repLine) {
        repLine = document.createElement("div");
        repLine.id = "result-rep-line";
        repLine.className = "result-rep-line";
        const content = document.querySelector(".result-content");
        if (content) content.insertBefore(repLine, $("result-records") || $("continue-btn"));
      }
      const change = lastResult.repChange;
      repLine.innerHTML = change >= 0
        ? `<span class="rep-gain">+${repText(change)}</span>`
        : `<span class="rep-loss">${repText(change)}</span>`;
    } else if (repLine) {
      repLine.remove();
    }

    let recordsPanel = $("result-records");
    if (isTwoPlayer || isEndless) {
      if (recordsPanel) recordsPanel.remove();
    } else {
      if (!recordsPanel) {
        recordsPanel = document.createElement("div");
        recordsPanel.id = "result-records";
        recordsPanel.className = "result-records";
        const content = document.querySelector(".result-content");
        if (content) content.insertBefore(recordsPanel, $("continue-btn"));
      }

      let html = "";
      const rival = lastResult.rivalName ? currentRival() : null;

      if (lastResult.record) {
        const record = lastResult.record;
        html += `
          <div><span>PERSONAL BEST TIME</span><span class="${record.newTime ? "new-record" : ""}">${formatTime(record.bestTime)}${record.newTime ? " · NEW RECORD!" : ""}</span></div>
          <div><span>BEST DRIFT POINTS</span><span class="${record.newDrift ? "new-record" : ""}">${Math.floor(record.bestDrift).toLocaleString()}${record.newDrift ? " · NEW RECORD!" : ""}</span></div>`;
      }

      if (lastResult.taRank) {
        html += `<div><span>TIME ATTACK BOARD</span><span class="${lastResult.taRank === 1 ? "new-record" : ""}">#${lastResult.taRank} ALL-TIME</span></div>`;
      }

      if (lastResult.driftMedal != null) {
        const m = lastResult.driftMedal;
        html += `<div><span>DRIFT MEDAL</span><span class="${m ? "new-record" : ""}">${MEDAL_ICONS[m]} ${MEDAL_NAMES[m] || "NONE"}</span></div>`;
      }

      if (rival) {
        html += `<div><span>POWER RATING</span><span>YOU ${powerRating(data.selectedCar)} · ${rival.name} ${powerRating(rival.carId, false)}</span></div>`;
      } else {
        html += `<div><span>POWER RATING</span><span>YOU ${powerRating(data.selectedCar)}</span></div>`;
      }

      recordsPanel.innerHTML = html;
    }

    let badgesPanel = $("result-badges");
    if (lastResult.badges?.length) {
      if (!badgesPanel) {
        badgesPanel = document.createElement("div");
        badgesPanel.id = "result-badges";
        badgesPanel.className = "result-badges";
        const content = document.querySelector(".result-content");
        if (content) content.insertBefore(badgesPanel, $("continue-btn"));
      }
      badgesPanel.innerHTML = lastResult.badges.map(b =>
        `<div>✦ BADGE EARNED — ${b.name} · +${moneyText(b.reward)}</div>`).join("");
    } else if (badgesPanel) {
      badgesPanel.remove();
    }

    const continueBtn = $("continue-btn");
    if (continueBtn) {
      continueBtn.textContent = isTwoPlayer ? "PLAY AGAIN"
        : isEndless ? "NEW RUN"
          : lastResult.againMode ? "RACE AGAIN" : "CONTINUE";
    }

    let menuBtn = $("result-menu-btn");
    if ((isTwoPlayer || isEndless || lastResult.againMode) && !menuBtn) {
      menuBtn = document.createElement("button");
      menuBtn.id = "result-menu-btn";
      menuBtn.className = "secondary-button";
      menuBtn.style.maxWidth = "340px";
      menuBtn.style.width = "100%";
      menuBtn.textContent = "MAIN MENU";
      if (continueBtn) continueBtn.insertAdjacentElement("afterend", menuBtn);
    }
    if (!isTwoPlayer && !isEndless && !lastResult.againMode && menuBtn) {
      menuBtn.remove();
    }

    updateMoney();
  }

  // ---------------------------------------------------------
  // MAIN GAME LOOP
  // ---------------------------------------------------------

  function loop(now) {
    if (!race.active) {
      race.animationFrame = null;
      return;
    }

    const dt = Math.min((now - race.lastTime) / 1000, 0.04);
    race.lastTime = now;

    if (race.resumeCountdown !== null) {
      updateResumeCountdown(dt);
    } else if (!race.paused) {
      if (race.countdown > 0) updateStartCountdown(dt);
      else updateDriving(dt);
    }

    drawRace();

    try {
      updateEngineAudio();
    } catch (error) {
      audio.ctx = null;
    }

    try {
      updateRadio();
    } catch (error) {
      radioEl = null;
    }

    race.animationFrame = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------
  // INITIALIZATION (each step isolated so one failure can
  // never take down the menu buttons)
  // ---------------------------------------------------------

  function safeStep(name, fn) {
    try {
      fn();
    } catch (error) {
      console.error("Touge Legends init step failed: " + name, error);
    }
  }

  safeStep("menu styles", ensureMenuStyles);
  safeStep("fullscreen button", injectFullscreenButton);
  safeStep("v3.3 styles", ensureV33Styles);
  safeStep("settings screen", ensureSettingsScreen);
  safeStep("two player screen", ensureTwoPlayerScreen);
  safeStep("trophy screen", ensureTrophyScreen);
  safeStep("stats screen", ensureStatsScreen);
  safeStep("menu buttons", injectMainMenuButtons);
  safeStep("profile rep", injectProfileRep);
  safeStep("course unlocks", ensureCourseUnlocks);
  safeStep("badges", checkBadges);

  updateMoney();

  safeStep("garage", renderGarage);
  safeStep("career", renderCareer);

  applySpeedUnitLabels();
  applyDisplayScale();
  applyScreenFill();

  showScreen("main-menu");

  window.TOUGE_DEBUG = {
    data, race, CARS, COURSES, RIVALS, TRACKS,
    startRace, startRace2P, startEndless, finishRace, resumeRace,
    setSeason: season => { seasonOverride = season; },
    getCamera, setView: v => { raceView = v; },
    applyDisplayScale, setUpgradeLevel, upgradesFor, powerRating,
    getLastResult: () => lastResult,
    STORY_SCENES, BADGES, checkBadges,
    startTestDrive, endTestDrive, sellCar, toggleFullscreen
  };

  const GAME_VERSION = "1.5";
  const BUILD_TAG = "v" + GAME_VERSION + " TURBO BOOST";
  const CLOUD_DB_URL = "https://touge-legends-2c36e-default-rtdb.firebaseio.com";
  const RELEASES = [
    { version: "1.5", date: "2026-12-15", name: "TURBO BOOST", items: [
      "Boost is now turbo-only: cars with a stock turbo boost out of the box, others unlock it with a TURBO KIT upgrade",
      "No turbo, no boost — the 4AGE legends (AE86, AE85) stay naturally aspirated",
      "SHIFT boost now costs some handling while it's active — boosting through a corner is a risk",
      "Normal cars cost ~15% more at the dealer",
      "The three boss cars (Takumi's AE86, Bunta's 22B, Shinji's Levin) are now true endgame targets: 500,000 / 650,000 / 800,000 REP"
    ] },
    { version: "1.4", date: "2026-12-15", name: "TUNED ECONOMY", items: [
      "Economy rebalance: reputation and yen rewards re-tuned from the first race to the final bosses",
      "Cars cost less and secret cars are reachable again, but you can only skip one or two cars ahead",
      "Grinding early rivals for money is out — beating harder drivers is the way to get rich",
      "Losing a race no longer drains reputation",
      "Start menu shows your current car; garage shows car names, not racer names"
    ] },
    { version: "1.3", date: "2026-12-15", name: "TANDEM BATTLE", items: [
      "2P total rework: handbrake drift (SPACE for P1, RIGHT SHIFT for P2), slipstream, mini-map for each player, hairpin warning arrows on both sides",
      "New 2P menu: garage-style car browsers with previews and stat bars, plus race toggles",
      "Race types: STANDARD or CHASE — the chaser must overtake before the leader finishes (250/400/600 m head start)",
      "Contact rules: BUMP, CLEAN, or NONE — chosen in the 2P menu",
      "Winner's podium in start-menu style + VS intro before every battle, name tags, and a sudden-death red pulse in the final 500 m",
      "Ghost rematch: race the winner's ghost after any 2P battle (toggleable)"
    ] },
    { version: "1.2.1", date: "2026-12-15", name: "TUNED BOSSES", items: [
      "Bosses start 35 m behind you and can be out-launched off the line",
      "Bosses brake into corners by physics — no more ungodly hairpin speeds",
      "When a boss leads, he eases off — the bigger his lead, the slower he runs",
      "Boss car perks: Takumi's AE86 +5% REP, Bunta's 22B +10% ¥, Shinji's Levin +5% grip"
    ] },
    { version: "1.2", date: "2026-12-15", name: "THE LAST MOUNTAIN", items: [
      "New final course: Mount Tsubaki, Kanagawa — 5.5 km, the longest pass in the game",
      "New final boss: Shinji Inui and his white Levin — the true last battle",
      "Unlocked only in New Game+ after beating every rival again at REMATCH LV.5 (ghost and Bunta included)"
    ] },
    { version: "1.1", date: "2026-12-14", name: "CLOUD SAVES", items: [
      "Cloud sync: upload your save with a code; downloading it moves the save to that PC (one download per code, so saves can't be duplicated)",
      "Same progress at home, at school, on any computer"
    ] },
    { version: "1.0", date: "2026-12-13", name: "FLEET COMPLETE", items: [
      "Full career: 7 mountain passes, 18 rivals, story intros, badges, medals, New Game+",
      "17 cars with upgrades, paint shop and dealership",
      "Drift physics, manual transmission, turbo, Irohazaka jump, rival AI that holds apex lines",
      "RACE RADIO playlist + engine and turbo audio",
      "Top-down owner-art sprites for the entire roster",
      "Single-file offline build (offline.html)"
    ] }
  ];
  try {
    if (!document.getElementById("game-build-tag")) {
      const tag = document.createElement("div");
      tag.id = "game-build-tag";
      tag.textContent = "BUILD " + BUILD_TAG;
      tag.style.cssText = "position:fixed;left:8px;bottom:6px;z-index:99999;color:#5a6572;font:9px monospace;letter-spacing:1px;pointer-events:none;text-transform:uppercase;";
      document.body.appendChild(tag);
    }
  } catch (error) {}

  console.log("Touge Legends " + BUILD_TAG + " initialized.");

})();
