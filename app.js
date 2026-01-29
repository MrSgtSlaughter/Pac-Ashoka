document.addEventListener('DOMContentLoaded', () => {
  // --- DOM ---
  const grid = document.querySelector('.grid');
  const scoreDisplay = document.getElementById('score');
  const levelDisplay = document.getElementById('level');
  const startBtn = document.getElementById('startBtn');
  const muteBtn = document.getElementById('muteBtn');
  const scaleSlider = document.getElementById('scaleSlider');
  const splash = document.getElementById('splash');
  const titleStartLink = document.getElementById('titleStartLink');

  const modalOverlay = document.getElementById('modalOverlay');
  const qTitle = document.getElementById('qTitle');
  const qText = document.getElementById('qText');
  const qChoices = document.getElementById('qChoices');
  const qFeedback = document.getElementById('qFeedback');

  // --- Bonus Round DOM ---
  const bonusOverlay = document.getElementById('bonusOverlay');
  const bonusTitle = document.getElementById('bonusTitle');
  const bonusDesc = document.getElementById('bonusDesc');
  const bonusVideo = document.getElementById('bonusVideo');
  const bonusTimerBar = document.getElementById('bonusTimerBar');
  const bonusStatus = document.getElementById('bonusStatus');
  const bonusQText = document.getElementById('bonusQText');
  const bonusChoices = document.getElementById('bonusChoices');
  const bonusFeedback = document.getElementById('bonusFeedback');
  const bonusStartBtn = document.getElementById('bonusStartBtn');

  // Bonus UI containers (used to hide/show UI sections)
  const bonusTimerWrap = bonusOverlay ? bonusOverlay.querySelector('.bonus-timer') : null;
  const bonusSideWrap = bonusOverlay ? bonusOverlay.querySelector('.bonus-side') : null;


  const leaderboardList = document.getElementById('leaderboardList');
  const scoreStatus = document.getElementById('scoreStatus');
  const playerNameInput = document.getElementById('playerName');
  const saveScoreBtn = document.getElementById('saveScoreBtn');
  const resetLbBtn = document.getElementById('resetLbBtn');

  // --- Audio ---
  // Uses provided .ogg assets for key events; beeps remain for feedback (correct/wrong/power).
  let audioCtx = null; // optional (beeps)
  let muted = false;
  let bonusActive = false;
  let heartbeatTimer = null;

  const htmlAudio = {
    ready: false,
    pelletPool: [],
    pelletIdx: 0,
    win: null,
    death: null
  };


  // --- Background Music ---
  const bgmAudio = {
    ready: false,
    el: null,
    baseVolume: 0.35,
    duckedVolume: 0.18,
  };

  function initBgm() {
    if (bgmAudio.ready) return;
    bgmAudio.el = new Audio('background.mp3');
    bgmAudio.el.loop = true;
    bgmAudio.el.preload = 'auto';
    bgmAudio.el.volume = bgmAudio.baseVolume;
    bgmAudio.el.muted = muted;
    bgmAudio.ready = true;
  }

  function setBgmDucked(ducked) {
    if (!bgmAudio.ready || !bgmAudio.el) return;
    bgmAudio.el.volume = ducked ? bgmAudio.duckedVolume : bgmAudio.baseVolume;
  }

  function syncBgmToState() {
    if (!bgmAudio.ready || !bgmAudio.el) return;
    bgmAudio.el.muted = muted;

    if (muted) {
      try { bgmAudio.el.pause(); } catch (e) {}
      return;
    }

    if (gameActive) {
      const p = bgmAudio.el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      try { bgmAudio.el.pause(); } catch (e) {}
    }
  }

  function initAudioContext() {
    if (audioCtx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
  }

  function loadHtmlAudio() {
    if (htmlAudio.ready) return;
    const mk = (src) => {
      const a = new Audio(src);
      a.preload = 'auto';
      a.volume = 0.9;
      return a;
    };

    // Pool for rapid pellet sounds without cutting off previous plays.
    htmlAudio.pelletPool = Array.from({ length: 6 }, () => mk('pellets.ogg'));
    htmlAudio.win = mk('you_win.ogg');
    htmlAudio.death = mk('you_lose.ogg');
    htmlAudio.ready = true;

    applyMuteToHtmlAudio();
  }

  function applyMuteToHtmlAudio() {
    if (!htmlAudio.ready) return;
    const all = [...htmlAudio.pelletPool, htmlAudio.win, htmlAudio.death].filter(Boolean);
    all.forEach((a) => { a.muted = muted; });

    if (bonusVideo && typeof bonusVideo.muted === 'boolean') bonusVideo.muted = muted;
    if (bgmAudio && bgmAudio.ready) syncBgmToState();
  }

  async function primeHtmlAudio() {
    // Must be called from a user gesture (Start click) to satisfy browser autoplay rules.
    loadHtmlAudio();
    const candidates = [htmlAudio.pelletPool[0], htmlAudio.win, htmlAudio.death].filter(Boolean);
    for (const a of candidates) {
      try {
        const prevVol = a.volume;
        a.volume = 0;
        a.currentTime = 0;
        const p = a.play();
        if (p && typeof p.then === 'function') await p;
        a.pause();
        a.currentTime = 0;
        a.volume = prevVol;
      } catch (_) {
        // Ignore: if priming is blocked, user-triggered plays usually still work (Chrome/Chromebooks).
      }
    }
  }

  function playHtml(name) {
    if (muted) return;
    loadHtmlAudio();

    try {
      if (name === 'pellet') {
        const a = htmlAudio.pelletPool[htmlAudio.pelletIdx % htmlAudio.pelletPool.length];
        htmlAudio.pelletIdx += 1;
        a.currentTime = 0;
        const p = a.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        return;
      }

      if (name === 'win' && htmlAudio.win) {
        htmlAudio.win.currentTime = 0;
        const p = htmlAudio.win.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        return;
      }

      if (name === 'death' && htmlAudio.death) {
        htmlAudio.death.currentTime = 0;
        const p = htmlAudio.death.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) {
      // swallow
    }
  }

  function beep({ f = 600, t = 0.06, type = 'square', g = 0.06 } = {}) {
    if (!audioCtx || muted) return;
    const o = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    o.type = type;
    o.frequency.value = f;
    gain.gain.value = g;
    o.connect(gain);
    gain.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + t);
  }

  function sfx(name) {
    // Use provided audio files for core game events
    if (name === 'pellet') return playHtml('pellet');
    if (name === 'win') return playHtml('win');
    if (name === 'death') return playHtml('death');

    // Beeps for other feedback
    switch (name) {
      case 'power':
        beep({ f: 520, t: 0.08, type: 'sawtooth', g: 0.04 });
        setTimeout(() => beep({ f: 780, t: 0.08, type: 'sawtooth', g: 0.04 }), 85);
        break;
      case 'correct':
        beep({ f: 950, t: 0.07, type: 'triangle', g: 0.06 });
        setTimeout(() => beep({ f: 1250, t: 0.07, type: 'triangle', g: 0.06 }), 80);
        break;
      case 'wrong':
        beep({ f: 220, t: 0.18, type: 'square', g: 0.05 });
        setTimeout(() => beep({ f: 160, t: 0.18, type: 'square', g: 0.05 }), 190);
        break;
      default:
        break;
    }
  }

  function playHeartbeatOnce() {
    if (!audioCtx || muted) return;

    const t0 = audioCtx.currentTime;

    function thump(at, freq, dur, peak) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, at);

      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(at);
      osc.stop(at + dur + 0.02);
    }

    // Two quick beats (lub-dub).
    thump(t0, 58, 0.12, 0.22);
    thump(t0 + 0.16, 72, 0.10, 0.18);
  }

  function startHeartbeat() {
    if (heartbeatTimer || muted) return;
    playHeartbeatOnce();
    heartbeatTimer = setInterval(playHeartbeatOnce, 900);
  }

  function stopHeartbeat() {
    if (!heartbeatTimer) return;
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }



  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? 'Unmute' : 'Mute';

    Object.values(htmlAudio).forEach((a) => {
      if (a && typeof a.muted === 'boolean') a.muted = muted;
    });

    if (bonusVideo && typeof bonusVideo.muted === 'boolean') bonusVideo.muted = muted;

    if (muted) stopHeartbeat();
    else if (bonusActive) startHeartbeat();

    initBgm();
    syncBgmToState();
  });


  scaleSlider.addEventListener('input', () => {
    const v = Number(scaleSlider.value);
    document.documentElement.style.setProperty('--cell', `${v}px`);
  });

  // Prevent the page from scrolling when using arrow keys.
  // Allow normal behavior inside form fields (e.g., leaderboard name input).
  const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);
  document.addEventListener(
    'keydown',
    (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      const isFormField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (!isFormField && SCROLL_KEYS.has(e.key)) e.preventDefault();
    },
    { passive: false }
  );

  // --- Game config ---
  const width = 28;

  // Tunables
  const INVINCIBLE_MS = 10000; // correct-answer reward duration

  // Stages: same maze, increasing difficulty via ghost speed.
  // Lower ghostMul => faster ghosts (interval ms).
  const levelConfigs = [
    // Level 1: novice
    { ghostMul: 1.00, chaseChance: 0.12, lairExitBias: 0.55 },
    // Level 2
    { ghostMul: 0.85, chaseChance: 0.22, lairExitBias: 0.70 },
    // Level 3
    { ghostMul: 0.75, chaseChance: 0.35, lairExitBias: 0.80 },
    // Level 4
    { ghostMul: 0.66, chaseChance: 0.48, lairExitBias: 0.90 },
    // Level 5: hardest in this run
    { ghostMul: 0.58, chaseChance: 0.62, lairExitBias: 0.95 }
  ];

  // Layout: 0 = pac-dot, 1 = wall, 2 = ghost-lair, 3 = power-pellet, 4 = empty
  const layout1 = [
1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
        1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
        1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1,
        1, 3, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 3, 1,
        1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1,
        1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
        1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1,
        1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1,
        1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
        1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1,
        1, 1, 1, 1, 1, 1, 0, 1, 1, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 1, 1, 0, 1, 1, 1, 1, 1, 1,
        1, 1, 1, 1, 1, 1, 0, 1, 1, 4, 1, 1, 1, 2, 2, 1, 1, 1, 4, 1, 1, 0, 1, 1, 1, 1, 1, 1,
        1, 1, 1, 1, 1, 1, 0, 1, 1, 4, 1, 2, 2, 2, 2, 2, 2, 1, 4, 1, 1, 0, 1, 1, 1, 1, 1, 1,
        4, 4, 4, 4, 4, 4, 0, 0, 0, 4, 1, 2, 2, 2, 2, 2, 2, 1, 4, 0, 0, 0, 4, 4, 4, 4, 4, 4,
        1, 1, 1, 1, 1, 1, 0, 1, 1, 4, 1, 2, 2, 2, 2, 2, 2, 1, 4, 1, 1, 0, 1, 1, 1, 1, 1, 1,
        1, 1, 1, 1, 1, 1, 0, 1, 1, 4, 1, 1, 1, 1, 1, 1, 1, 1, 4, 1, 1, 0, 1, 1, 1, 1, 1, 1,
        1, 1, 1, 1, 1, 1, 0, 1, 1, 4, 1, 1, 1, 1, 1, 1, 1, 1, 4, 1, 1, 0, 1, 1, 1, 1, 1, 1,
        1, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 1,
        1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1,
        1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1,
        1, 3, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 3, 1,
        1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1,
        1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1,
        1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1,
        1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1,
        1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1,
        1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
        1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1
  ];

  // Stages: by default we reuse the same maze each stage.
  // If you want unique boards, add more 784-length layout arrays and map them to stages.
  const levelLayouts = levelConfigs.map(() => layout1);

  const QUESTIONS_T4L6 = [
    {
      q: "Which river system supported India’s first civilization?",
      choices: [
        "Indus River system",
        "Nile River system",
        "Amazon River system",
        "Yangtze River system",
      ],
      correct: 0,
    },
    {
      q: "What is a river system?",
      choices: [
        "A main river and all rivers/streams that drain into it",
        "A single lake with no rivers",
        "A desert with no water",
        "A mountain range",
      ],
      correct: 0,
    },
    {
      q: "Which river once flowed parallel to the Indus but is now mostly dry?",
      choices: [
        "Saraswati",
        "Ganges",
        "Brahmaputra",
        "Tigris",
      ],
      correct: 0,
    },
    {
      q: "Seasonal winds that bring summer rains to much of India are called…",
      choices: [
        "Monsoons",
        "Trade winds",
        "Blizzards",
        "Jet streams",
      ],
      correct: 0,
    },
    {
      q: "Why was the Indus Valley soil so good for farming?",
      choices: [
        "Floods left behind rich soil",
        "Volcanoes covered it in ash",
        "It was covered in glaciers",
        "It had no rocks",
      ],
      correct: 0,
    },
    {
      q: "After the Indus civilization declined, which region became the center of Indian civilization?",
      choices: [
        "Ganges Plain",
        "Sahara Desert",
        "Arctic Circle",
        "Alps",
      ],
      correct: 0,
    },
    {
      q: "What did archaeologists discover in the 1920s that helped us learn about the Indus Valley civilization?",
      choices: [
        "Ruins of Harappa and Mohenjo-Daro",
        "A Roman colosseum",
        "A Viking ship",
        "A Great Wall gate",
      ],
      correct: 0,
    },
    {
      q: "Indus Valley cities were often built with streets in a…",
      choices: [
        "Grid pattern",
        "Spiral pattern",
        "Random maze",
        "Single straight line",
      ],
      correct: 0,
    },
    {
      q: "Many Indus Valley houses had bathrooms and wastewater flowed into…",
      choices: [
        "Brick-lined sewage channels (sewers)",
        "Open ocean pipes",
        "Underground lava tubes",
        "Wooden barrels only",
      ],
      correct: 0,
    },
    {
      q: "What is a granary?",
      choices: [
        "A building used to store grain",
        "A temple for prayer",
        "A river bridge",
        "A weapon factory",
      ],
      correct: 0,
    },
    {
      q: "Indus Valley traders used stone seals mainly to…",
      choices: [
        "Identify goods in trade",
        "Measure rainfall",
        "Predict eclipses",
        "Train horses",
      ],
      correct: 0,
    },
    {
      q: "Which of these was a valuable wood traded from India?",
      choices: [
        "Teak",
        "Pine",
        "Balsa",
        "Redwood",
      ],
      correct: 0,
    },
    {
      q: "What evidence suggests the Indus people were well organized?",
      choices: [
        "Common weights and measures and planned cities",
        "No houses existed",
        "Only caves were used",
        "No farming took place",
      ],
      correct: 0,
    },
    {
      q: "A citadel in Indus cities was a…",
      choices: [
        "Fortified, walled area often on a raised platform",
        "Type of crop field",
        "Kind of boat",
        "Small tool",
      ],
      correct: 0,
    },
    {
      q: "Why are scholars unsure about Indus rulers?",
      choices: [
        "No royal statues or tombs have been found",
        "They wrote everything in English",
        "All cities were underwater",
        "They used airplanes",
      ],
      correct: 0,
    },
    {
      q: "One leading theory for why the Indus civilization declined is…",
      choices: [
        "Climate change and long-term drought",
        "Alien invasion",
        "Instant global ice age",
        "Newspaper shortages",
      ],
      correct: 0,
    },
    {
      q: "The Indo-Aryans composed sacred hymns known as the…",
      choices: [
        "Vedas",
        "Torah",
        "Gospels",
        "Odyssey",
      ],
      correct: 0,
    },
    {
      q: "The language of the Vedas is…",
      choices: [
        "Sanskrit",
        "Latin",
        "Mandarin",
        "Spanish",
      ],
      correct: 0,
    },
    {
      q: "Which is the oldest of the Vedas?",
      choices: [
        "Rig Veda",
        "Sama Veda",
        "Yajur Veda",
        "Atharva Veda",
      ],
      correct: 0,
    },
    {
      q: "Early Indo-Aryans measured wealth mainly by the size of their…",
      choices: [
        "Cattle herds",
        "Gold mines",
        "Car fleets",
        "Book collections",
      ],
      correct: 0,
    },
    {
      q: "In ancient India, varnas were groupings based on…",
      choices: [
        "Skill/role in society",
        "Hair color",
        "Height",
        "Favorite food",
      ],
      correct: 0,
    },
    {
      q: "Which varna included priests and teachers?",
      choices: [
        "Brahmins",
        "Kshatriyas",
        "Vaishyas",
        "Sudras",
      ],
      correct: 0,
    },
    {
      q: "A jati is best described as…",
      choices: [
        "An occupation-based birth group (caste)",
        "A river flood",
        "A type of monsoon",
        "A mountain pass",
      ],
      correct: 0,
    },
    {
      q: "Which group was later called Dalits (formerly “Untouchables”)?",
      choices: [
        "People who did work considered impure",
        "Kings and queens",
        "Priests and teachers",
        "Merchants and bankers",
      ],
      correct: 0,
    },
    {
      q: "In Hinduism, Brahman is…",
      choices: [
        "The supreme spiritual force behind all things",
        "A city in the Indus Valley",
        "A kind of weapon",
        "A Greek king",
      ],
      correct: 0,
    },
    {
      q: "The Upanishads are important because they…",
      choices: [
        "Teach ideas about life, death, and the soul and became Hindu scriptures",
        "Describe Roman law codes",
        "Explain how to build pyramids",
        "List baseball rules",
      ],
      correct: 0,
    },
    {
      q: "The Ramayana and Mahabharata are…",
      choices: [
        "Epic poems that teach moral and religious ideals",
        "Indus trade routes",
        "Buddhist monasteries",
        "Kinds of irrigation ditches",
      ],
      correct: 0,
    },
    {
      q: "In Hinduism, karma is…",
      choices: [
        "The effects of a person’s actions",
        "A type of temple",
        "A caste title",
        "A river delta",
      ],
      correct: 0,
    },
    {
      q: "Dharma in Hinduism means…",
      choices: [
        "Duty / righteous action",
        "A desert",
        "A spy network",
        "A metal coin",
      ],
      correct: 0,
    },
    {
      q: "Moksha is…",
      choices: [
        "Liberation from reincarnation",
        "A citywide sewer",
        "A trade seal",
        "A kind of cattle",
      ],
      correct: 0,
    },
    {
      q: "According to Buddhism, the Four Noble Truths teach that…",
      choices: [
        "Desire causes suffering and there is a path to end it",
        "Only kings suffer",
        "Suffering is impossible",
        "We should seek more selfish desires",
      ],
      correct: 0,
    },
    {
      q: "What is the goal of the Eightfold Path?",
      choices: [
        "To reach nirvana and end suffering",
        "To win wars",
        "To build citadels",
        "To create more castes",
      ],
      correct: 0,
    },
    {
      q: "Nirvana is best described as…",
      choices: [
        "A state of peace without desire or suffering",
        "A river system",
        "A war strategy",
        "A monsoon wind",
      ],
      correct: 0,
    },
    {
      q: "The Buddha’s “Middle Way” means…",
      choices: [
        "Avoiding extremes of luxury and self-denial",
        "Always choosing war",
        "Only eating one food",
        "Refusing to meditate",
      ],
      correct: 0,
    },
    {
      q: "Chandragupta Maurya built a bureaucracy to…",
      choices: [
        "Carry out government rules across the empire",
        "Write the Vedas",
        "End all trade",
        "Stop farming",
      ],
      correct: 0,
    },
    {
      q: "According to the lesson, Maurya tax workers collected about what percent of crops?",
      choices: [
        "25%",
        "5%",
        "75%",
        "100%",
      ],
      correct: 0,
    },
    {
      q: "What was one reason Ashoka turned from war to peace?",
      choices: [
        "He regretted the suffering caused by the Kalinga War",
        "He wanted to invade Rome",
        "He ran out of roads",
        "He disliked trade",
      ],
      correct: 0,
    },
    {
      q: "Ashoka promoted tolerance, meaning…",
      choices: [
        "Respecting different beliefs and customs",
        "Forcing one religion on everyone",
        "Banning all ceremonies",
        "Never listening to others",
      ],
      correct: 0,
    },
    {
      q: "How did Ashoka spread his moral messages across the empire?",
      choices: [
        "Stone pillars with carved edicts",
        "Social media posts",
        "Paper newspapers",
        "Secret codes only",
      ],
      correct: 0,
    },
    {
      q: "A stupa is…",
      choices: [
        "A Buddhist commemorative burial mound/monument",
        "A Roman arena",
        "A river dam",
        "A caste group",
      ],
      correct: 0,
    },
  ];

  // --- Leaderboard (localStorage) ---
  const LB_KEY = 'pac_ashoka_leaderboard_v1';
  // Optional: Google Sheets / Apps Script leaderboard endpoint.
  // If you publish an Apps Script as a Web App, paste the URL here.
  // It should accept:
  //   POST { name, score } -> { ok: true }
  //   GET  -> { scores: [{ name, score }, ...] }
  const LEADERBOARD_ENDPOINT = 'https://script.google.com/macros/s/AKfycbz3EkHZ8tmkwU2i8MLNfQ69rYORimxund249_ZDLxfznhDwReVvUWpdCo28roiEXs9o/exec';

  let remoteLeaderboard = null;
  let remoteLbLoading = false;
  let lastSavedSig = null;

  async function fetchRemoteLeaderboard() {
    if (!LEADERBOARD_ENDPOINT) return null;
    if (remoteLbLoading) return remoteLeaderboard;
    remoteLbLoading = true;
    try {
      const tryUrls = [
        `${LEADERBOARD_ENDPOINT}?action=get`,
        `${LEADERBOARD_ENDPOINT}?mode=get`,
        `${LEADERBOARD_ENDPOINT}?op=get`,
        LEADERBOARD_ENDPOINT,
      ];

      let data = null;
      for (const url of tryUrls) {
        try {
          const res = await fetch(url, { method: 'GET', cache: 'no-store' });
          if (!res.ok) continue;
          data = await res.json();
          if (data) break;
        } catch {
          // try next url
        }
      }

      if (!data) throw new Error('No leaderboard response');

      const scoresRaw = Array.isArray(data)
        ? data
        : Array.isArray(data.scores)
          ? data.scores
          : Array.isArray(data.data)
            ? data.data
            : Array.isArray(data.items)
              ? data.items
              : null;

      if (!scoresRaw) throw new Error('Bad leaderboard payload');

      remoteLeaderboard = scoresRaw
        .map((r) => ({
          name: String((r && r.name) || '').slice(0, 12),
          score: Number((r && r.score) || 0) || 0,
          ts: Number((r && r.ts) || Date.now()) || Date.now(),
        }))
        .sort((a, b) => b.score - a.score);

      return remoteLeaderboard;
    } catch (err) {
      console.warn('Remote leaderboard error:', err);
      remoteLeaderboard = null;
      return null;
    } finally {
      remoteLbLoading = false;
    }
  }

  async function postRemoteScore(name, scoreValue) {
    if (!LEADERBOARD_ENDPOINT) return false;

    // Try POST (preferred). If the Apps Script doesn't allow POST or CORS blocks it,
    // fall back to a GET with query parameters.
    try {
      const res = await fetch(LEADERBOARD_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', name, score: scoreValue }),
      });
      if (!res.ok) throw new Error(`POST failed: ${res.status}`);
      await fetchRemoteLeaderboard();
      return true;
    } catch (err) {
      try {
        const url = `${LEADERBOARD_ENDPOINT}?action=submit&name=${encodeURIComponent(name)}&score=${encodeURIComponent(scoreValue)}`;
        const res2 = await fetch(url, { method: 'GET', cache: 'no-store' });
        if (!res2.ok) throw new Error(`GET submit failed: ${res2.status}`);
        await fetchRemoteLeaderboard();
        return true;
      } catch (err2) {
        console.warn('Remote score submit error:', err, err2);
        return false;
      }
    }
  }


  function loadLeaderboard() {
    try {
      const raw = localStorage.getItem(LB_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveLeaderboard(items) {
    localStorage.setItem(LB_KEY, JSON.stringify(items));
  }

  function renderLeaderboard() {
    // Remote endpoint (optional). If it fails, we fall back to local scores.
    if (LEADERBOARD_ENDPOINT) {
      if (!remoteLeaderboard && !remoteLbLoading) fetchRemoteLeaderboard().then(() => renderLeaderboard());

      const items = Array.isArray(remoteLeaderboard) ? remoteLeaderboard : loadLeaderboard();
      leaderboardList.innerHTML = '';

      if (remoteLbLoading && !items.length) {
        const li = document.createElement('li');
        li.textContent = 'Loading leaderboard…';
        leaderboardList.appendChild(li);
        return;
      }

      if (!items.length) {
        const li = document.createElement('li');
        li.textContent = 'No scores yet.';
        leaderboardList.appendChild(li);
        return;
      }

      items.slice(0, 10).forEach((row, idx) => {
        const li = document.createElement('li');
        const span = document.createElement('span');
        span.textContent = `#${idx + 1} ${row.name}`;
        const strong = document.createElement('strong');
        strong.textContent = String(row.score);
        li.appendChild(span);
        li.appendChild(strong);
        leaderboardList.appendChild(li);
      });
      return;
    }

    // Local (offline) leaderboard.
    const items = loadLeaderboard();
    leaderboardList.innerHTML = '';

    if (!items.length) {
      const li = document.createElement('li');
      li.textContent = 'No scores yet.';
      leaderboardList.appendChild(li);
      return;
    }

    items.slice(0, 10).forEach((row, idx) => {
      const li = document.createElement('li');
      const span = document.createElement('span');
        span.textContent = `#${idx + 1} ${row.name}`;
        const strong = document.createElement('strong');
        strong.textContent = String(row.score);
        li.appendChild(span);
        li.appendChild(strong);
      leaderboardList.appendChild(li);
    });
  }

  async function addScoreToLeaderboard(name, scoreValue) {
    const safeName = String(name || '').trim().slice(0, 12);
    const safeScore = Math.max(0, Number(scoreValue || 0) | 0);
    if (!safeName) {
      if (scoreStatus) {
        scoreStatus.textContent = 'Enter a name first.';
        scoreStatus.classList.add('error');
      }
      return false;
    }

    const sig = `${safeName}|${safeScore}`;
    if (lastSavedSig === sig) {
      if (scoreStatus) {
        scoreStatus.textContent = 'Score already saved.';
        scoreStatus.classList.remove('error');
      }
      return true;
    }
    lastSavedSig = sig;

    // Always keep a local copy (works offline).
    const lb = loadLeaderboard();
    lb.push({ name: safeName, score: safeScore, ts: Date.now() });
    lb.sort((a, b) => b.score - a.score);
    saveLeaderboard(lb.slice(0, 25));

    // Optional: also push to remote sheet.
    if (LEADERBOARD_ENDPOINT) {
      await postRemoteScore(safeName, safeScore);
    }

    renderLeaderboard();
    if (scoreStatus) {
      scoreStatus.textContent = 'Saved!';
      scoreStatus.classList.remove('error');
    }
    return true;
  }

  saveScoreBtn.addEventListener('click', async () => {
    const ok = await addScoreToLeaderboard(playerNameInput.value, score);
    if (ok) {
      sfx('correct');
    } else {
      sfx('wrong');
    }
  });

  resetLbBtn.addEventListener('click', () => {
    localStorage.removeItem(LB_KEY);
    renderLeaderboard();
    if (scoreStatus) scoreStatus.textContent = '';
  });

  renderLeaderboard();

  // --- Game state ---
  let squares = [];
  let currentLevel = 0;
  let score = 0;
  let pelletsRemaining = 0;

  let pacmanCurrentIndex = 490;
  const pacmanStartIndex = 490;
  let pacmanRotation = 0;

  let gameActive = false;
  let paused = false;

  let questionOrder = [];
  let questionPtr = 0;

  const ghostsBase = [
    { className: 'blinky', startIndex: 348, baseSpeed: 250 },
    { className: 'pinky', startIndex: 376, baseSpeed: 400 },
    { className: 'inky', startIndex: 351, baseSpeed: 300 },
    { className: 'clyde', startIndex: 379, baseSpeed: 500 }
  ];

  let ghosts = [];
  let invincibleUntil = 0;

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function resetQuestionOrder() {
    questionOrder = shuffle([...Array(QUESTIONS_T4L6.length).keys()]);
    questionPtr = 0;
  }

  function getNextQuestion() {
    if (!questionOrder.length || questionPtr >= questionOrder.length) resetQuestionOrder();
    const idx = questionOrder[questionPtr++];
    return QUESTIONS_T4L6[idx];
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function buildShuffledChoices(item) {
    const correctText = item.choices[item.correct];
    const shuffled = shuffleArray(item.choices.slice());
    const correctIndex = Math.max(0, shuffled.indexOf(correctText));
    return { shuffled, correctIndex };
  }



  function updateHud() {
    scoreDisplay.textContent = String(score);
    levelDisplay.textContent = `${currentLevel + 1}/${levelLayouts.length}`;
  }

  function clearGrid() {
    grid.innerHTML = '';
    squares = [];
  }

  function createBoard(levelIndex) {
    clearGrid();

    const layout = levelLayouts[levelIndex];
    pelletsRemaining = 0;

    for (let i = 0; i < layout.length; i++) {
      const square = document.createElement('div');
      grid.appendChild(square);
      squares.push(square);

      if (layout[i] === 0) {
        square.classList.add('pac-dot');
        pelletsRemaining++;
      } else if (layout[i] === 1) {
        square.classList.add('wall');
      } else if (layout[i] === 2) {
        square.classList.add('ghost-lair');
      } else if (layout[i] === 3) {
        square.classList.add('power-pellet');
        pelletsRemaining++;
      }
    }

    // Reset entities
    pacmanCurrentIndex = pacmanStartIndex;
    pacmanRotation = 0;
    squares[pacmanCurrentIndex].classList.add('pac-man');

    ghosts = ghostsBase.map((g) => ({
      className: g.className,
      startIndex: g.startIndex,
      currentIndex: g.startIndex,
      speed: Math.max(90, Math.round(g.baseSpeed * levelConfigs[levelIndex].ghostMul)),
      timerId: null,
      isScared: false
    }));

    ghosts.forEach((ghost) => {
      squares[ghost.currentIndex].classList.add('ghost', ghost.className);
    });

    invincibleUntil = 0;

    updateHud();
  }

  // Back-compat: older stage-advance code calls createBoardForLevel().
  function createBoardForLevel(levelIndex) {
    return createBoard(levelIndex);
  }



  function setPacmanTransform(deg) {
    const sq = squares[pacmanCurrentIndex];
    if (!sq) return;
    sq.style.transform = `rotate(${deg}deg)`;
  }

  function clearPacmanTransform(index) {
    if (squares[index]) squares[index].style.transform = '';
  }

  function startGhosts() {
    ghosts.forEach((ghost) => {
      if (ghost.timerId) clearInterval(ghost.timerId);
      ghost.timerId = setInterval(() => moveGhost(ghost), ghost.speed);
    });
  }

  function stopGhosts() {
    ghosts.forEach((ghost) => {
      if (ghost.timerId) {
        clearInterval(ghost.timerId);
        ghost.timerId = null;
      }
    });
  }

  function setGhostScaredAll(scared) {
    ghosts.forEach((ghost) => {
      ghost.isScared = scared;
      // Visual state handled by moveGhost + checkCollision too
      if (squares[ghost.currentIndex]) {
        if (scared) squares[ghost.currentIndex].classList.add('scared-ghost');
        else squares[ghost.currentIndex].classList.remove('scared-ghost');
      }
    });
  }

  function grantInvincibility(ms) {
    invincibleUntil = Math.max(invincibleUntil, Date.now() + ms);
    setGhostScaredAll(true);
    setTimeout(() => {
      if (Date.now() >= invincibleUntil) setGhostScaredAll(false);
    }, ms + 30);
  }

  function isInvincible() {
    return Date.now() < invincibleUntil;
  }

  function manhattan(a, b) {
    const ax = a % width;
    const ay = Math.floor(a / width);
    const bx = b % width;
    const by = Math.floor(b / width);
    return Math.abs(ax - bx) + Math.abs(ay - by);
  }

  function moveGhost(ghost) {
    if (!gameActive || paused) return;

    const cfg = levelConfigs[currentLevel] || levelConfigs[0];
    const directions = [-1, +1, -width, +width];

    const tryMove = (d) => {
      const next = ghost.currentIndex + d;
      const nextSq = squares[next];
      if (!nextSq) return false;
      if (nextSq.classList.contains('wall') || nextSq.classList.contains('ghost')) return false;
      return true;
    };

    const validDirs = directions.filter(tryMove);
    if (!validDirs.length) return;

    // Get ghosts out of the lair faster, especially in later levels.
    const inLair = squares[ghost.currentIndex]?.classList.contains('ghost-lair');
    if (inLair) {
      const up = -width;
      if (tryMove(up) && Math.random() < (cfg.lairExitBias ?? 0.7)) {
        validDirs.length = 0;
        validDirs.push(up);
      }
    }

    let direction;

    // Increase difficulty by adding a modest "chase" tendency as levels progress.
    const useChase = Math.random() < (cfg.chaseChance ?? 0);
    if (useChase && validDirs.length) {
      const pac = pacmanCurrentIndex;
      // When scared, tend to run away; otherwise tend to move toward Pac-Ashoka.
      const best = validDirs.reduce((acc, d) => {
        const next = ghost.currentIndex + d;
        const dist = manhattan(next, pac);
        if (acc === null) return { d, dist };
        if (ghost.isScared) {
          // maximize distance
          return dist > acc.dist ? { d, dist } : acc;
        }
        // minimize distance
        return dist < acc.dist ? { d, dist } : acc;
      }, null);
      direction = best?.d;
    }

    if (direction == null) {
      // Default: random walk
      direction = validDirs[Math.floor(Math.random() * validDirs.length)];
    }

    const old = ghost.currentIndex;
    squares[old].classList.remove('ghost', ghost.className, 'scared-ghost');

    if (tryMove(direction)) ghost.currentIndex += direction;

    squares[ghost.currentIndex].classList.add('ghost', ghost.className);
    if (ghost.isScared) squares[ghost.currentIndex].classList.add('scared-ghost');

    checkCollision();
  }

  function showModal() {
    modalOverlay.classList.remove('hidden');
    modalOverlay.setAttribute('aria-hidden', 'false');
  }

  function hideModal() {
    modalOverlay.classList.add('hidden');
    modalOverlay.setAttribute('aria-hidden', 'true');
  }

  function askQuestion() {
    if (!gameActive) return;

    const item = getNextQuestion();
    if (!item) return;

    // Pause the game cleanly (avoid leaving timers running).
    paused = true;
    stopGhosts();
    initBgm();
    setBgmDucked(true);

    showModal();
    qTitle.textContent = 'Topic 4 Lesson 6: The Mauryan Empire';
    qText.textContent = item.q;
    qFeedback.textContent = '';
    qChoices.innerHTML = '';

    const { shuffled, correctIndex } = buildShuffledChoices(item);

    shuffled.forEach((choiceText, idx) => {
      const btn = document.createElement('button');
      const letter = String.fromCharCode(65 + idx);
      const strong = document.createElement('strong');
      strong.textContent = `${letter}. `;
      btn.appendChild(strong);
      btn.appendChild(document.createTextNode(choiceText));
      btn.addEventListener('click', () => {
        // Disable input immediately (prevents double-click race bugs).
        Array.from(qChoices.querySelectorAll('button')).forEach(b => (b.disabled = true));

        const isCorrect = idx === correctIndex;
        qFeedback.textContent = isCorrect ? 'Correct! Power mode activated.' : 'Incorrect.';
        if (isCorrect) {
          sfx('correct');
          score += 250;
          updateHud();
        } else {
          sfx('wrong');
        }

        // Close the modal after a short beat, then either resume or transition.
        setTimeout(() => {
          hideModal();
          setBgmDucked(false);

          if (isCorrect) {
            grantInvincibility(INVINCIBLE_MS);
          }

          // If that was the last pellet, advance the stage immediately.
          checkWin();

          // If checkWin() started a transition, it owns the pause/state now.
          if (transitioning) {
            syncBgmToState();
            return;
          }

          paused = false;
          startGhosts();
          syncBgmToState();
        }, 450);
      });

      qChoices.appendChild(btn);
    });
  }


  // --- Bonus Round (after each cleared stage) ---
  let transitioning = false;

  const BONUS_REQUIRED = 3;
  const BONUS_WRONG_PENALTY_MS = 2000;
  const BONUS_BASE_POINTS = 500;
  const BONUS_POINTS_PER_LEVEL = 250;
  const BONUS_TIME_BY_LEVEL = [20000, 18000, 16000, 14000, 12000];

  function showBonus() {
    bonusOverlay.classList.remove('hidden');
    bonusOverlay.setAttribute('aria-hidden', 'false');
    bonusActive = true;
    startHeartbeat();
  }

  function hideBonus() {
    bonusOverlay.classList.add('hidden');
    bonusOverlay.setAttribute('aria-hidden', 'true');
    bonusActive = false;
    stopHeartbeat();
  }

  function clearBonusUI() {
    bonusStatus.textContent = '';
    bonusQText.textContent = '';
    bonusChoices.innerHTML = '';
    bonusFeedback.textContent = '';
  }

  function playVideoSafely(videoEl) {
    if (!videoEl) return;
    const p = videoEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  function runBonusRound(levelIndex) {
    return new Promise((resolve) => {
      const totalMs = BONUS_TIME_BY_LEVEL[Math.min(levelIndex, BONUS_TIME_BY_LEVEL.length - 1)];
      let deadline = 0;
      let correctCount = 0;
      let done = false;
      let timerId = null;

      paused = true;
      stopGhosts();
      initBgm();
      setBgmDucked(true);

      clearBonusUI();
      bonusTitle.textContent = 'Bonus Round: Ghost Karana';
      bonusDesc.textContent = `Answer ${BONUS_REQUIRED} questions correctly before time runs out. Wrong answers cost ${Math.round(BONUS_WRONG_PENALTY_MS / 1000)}s.`;
      bonusVideo.src = 'ghostkarana.mp4';
      bonusVideo.loop = true;
      bonusVideo.controls = false;
      bonusVideo.muted = muted;
      bonusVideo.currentTime = 0;

      // Initial (pre-start) UI. We require a click to begin so video/audio
      // are reliable across browsers.
      if (bonusTimerWrap) bonusTimerWrap.classList.add('hidden');
      bonusStartBtn.classList.remove('hidden');
      bonusStartBtn.textContent = 'Start Bonus';
      bonusStartBtn.onclick = null;
      bonusQText.textContent = 'Press Start to begin the Bonus Round.';
      bonusChoices.innerHTML = '';
      bonusFeedback.textContent = '';
      bonusStatus.textContent = `Goal: Answer ${BONUS_REQUIRED} correctly before time runs out.`;

      showBonus();

      function updateTimer() {
        const remaining = Math.max(0, deadline - Date.now());
        const pct = (remaining / totalMs) * 100;
        bonusTimerBar.style.width = `${pct}%`;
        if (remaining <= 0) finish(false);
      }

      function askBonusQuestion() {
        if (done) return;
        bonusFeedback.textContent = '';
        const item = getNextQuestion();
        bonusQText.textContent = item.q;
        bonusChoices.innerHTML = '';

        const { shuffled, correctIndex } = buildShuffledChoices(item);

        shuffled.forEach((choice, idx) => {
          const btn = document.createElement('button');
          btn.className = 'btn choice-btn';
          const letter = String.fromCharCode(65 + idx);
          btn.textContent = `${letter}. ${choice}`;
          btn.addEventListener('click', () => {
            if (done) return;
            bonusChoices.querySelectorAll('button').forEach((b) => (b.disabled = true));

            const isCorrect = idx === correctIndex;
            if (isCorrect) {
              correctCount += 1;
              sfx('correct');
              bonusFeedback.textContent = 'Correct!';
            } else {
              sfx('wrong');
              deadline -= BONUS_WRONG_PENALTY_MS;
              bonusFeedback.textContent = 'Incorrect (-' + Math.round(BONUS_WRONG_PENALTY_MS / 1000) + 's).';
            }

            bonusStatus.textContent = `Correct: ${correctCount}/${BONUS_REQUIRED}`;

            if (correctCount >= BONUS_REQUIRED) {
              finish(true);
              return;
            }

            setTimeout(askBonusQuestion, 350);
          });
          bonusChoices.appendChild(btn);
        });
      }

      function playOutcomeVideo(success) {
        return new Promise((r) => {
          const src = success ? 'bonusyes.mp4' : 'bonusno.mp4';
          bonusVideo.src = src;
          bonusVideo.loop = false;
          bonusVideo.controls = false;
          bonusVideo.currentTime = 0;
          bonusVideo.muted = muted;

          let resolved = false;
          const finishVid = () => {
            if (resolved) return;
            resolved = true;
            bonusVideo.onended = null;
            r();
          };

          bonusVideo.onended = finishVid;
          playVideoSafely(bonusVideo);

          // Fallback in case onended doesn't fire (some mobile browsers).
          setTimeout(finishVid, 6000);
        });
      }

      function finish(success) {
        if (done) return;
        done = true;

        bonusActive = false;
        stopHeartbeat();

        if (timerId) clearInterval(timerId);

        bonusChoices.innerHTML = '';
        bonusQText.textContent = '';
        bonusStartBtn.classList.add('hidden');

        if (success) {
          const bonusPoints = BONUS_BASE_POINTS + (BONUS_POINTS_PER_LEVEL * levelIndex);
          score += bonusPoints;
          updateHud();
          bonusStatus.textContent = `BONUS WIN! +${bonusPoints} points`;
          bonusFeedback.textContent = 'Nice run.';
        } else {
          bonusStatus.textContent = 'BONUS FAILED — no bonus points';
          bonusFeedback.textContent = 'Next stage starting...';
        }

        playOutcomeVideo(success).then(() => {
          // Cleanup
          bonusVideo.pause();
          bonusVideo.removeAttribute('src');
          bonusVideo.load();

          hideBonus();
          setBgmDucked(false);
          resolve(success);
        });
      }

      // Require an explicit click to begin the bonus round.
      // This avoids autoplay restrictions that can otherwise leave the
      // bonus UI looking "empty" on some browsers.
      const beginBonus = () => {
        if (done) return;
        bonusStartBtn.classList.add('hidden');
        if (bonusTimerWrap) bonusTimerWrap.classList.remove('hidden');

        correctCount = 0;
        bonusStatus.textContent = `Correct: ${correctCount}/${BONUS_REQUIRED}`;
        deadline = Date.now() + totalMs;

        updateTimer();
        if (timerId) clearInterval(timerId);
        timerId = setInterval(updateTimer, 80);

        // Start ghost video + first question
        playVideoSafely(bonusVideo);
        askBonusQuestion();
      };

      bonusStartBtn.onclick = beginBonus;
    });
  }


  function checkCollision() {
    if (!gameActive) return;

    const pacSq = squares[pacmanCurrentIndex];
    if (!pacSq) return;

    if (pacSq.classList.contains('ghost')) {
      const scared = isInvincible();

      if (!scared) {
        // Game over
        gameOver(false);
        return;
      }

      // If invincible, "eat" the ghost(s) on this square
      const ghostsHere = ghosts.filter(g => g.currentIndex === pacmanCurrentIndex);
      if (ghostsHere.length) {
        ghostsHere.forEach((g) => {
          squares[g.currentIndex].classList.remove('ghost', g.className, 'scared-ghost');
          g.currentIndex = g.startIndex;
          squares[g.currentIndex].classList.add('ghost', g.className);
        });
        score += 25;
        updateHud();
        sfx('power');
      }
    }
  }

  function eatPelletIfPresent() {
    const sq = squares[pacmanCurrentIndex];
    if (!sq) return false;

    if (sq.classList.contains('pac-dot')) {
      sq.classList.remove('pac-dot');
      score += 1;
      pelletsRemaining -= 1;
      updateHud();
      sfx('pellet');
      return 'dot';
    }

    if (sq.classList.contains('power-pellet')) {
      sq.classList.remove('power-pellet');
      score += 10;
      pelletsRemaining -= 1;
      updateHud();
      // Treat power pellets as pellets for the provided sound effect
      sfx('pellet');
      return 'power';
    }

    return false;
  }

  function checkWin() {
    if (!gameActive) return;
    if (pelletsRemaining > 0) return;
    if (transitioning) return;

    transitioning = true;

    paused = true;
    stopGhosts();
    sfx('win');

    const isLast = currentLevel >= levelLayouts.length - 1;

    runBonusRound(currentLevel).then(() => {
      if (isLast) {
        transitioning = false;
        gameOver(true);
        return;
      }

      currentLevel += 1;
      createBoardForLevel(currentLevel);

      paused = false;
      startGhosts();
      transitioning = false;
    });
  }


    function gameOver(didWin) {
    gameActive = false;
    paused = true;
    if (bgmAudio && bgmAudio.ready) syncBgmToState();
    stopGhosts();

    if (!didWin) sfx('death');

    qTitle.textContent = didWin ? 'Run Complete' : 'Game Over';
    qText.textContent = didWin
      ? 'Nice. Your score will be saved if you entered a name (right). Click Restart to play again.'
      : 'Your score will be saved if you entered a name (right). Click Restart to try again.';

    // Auto-save if a name is already present (students often forget to click Save).
    const nameNow = (playerNameInput.value || '').trim();
    if (nameNow) {
      saveScoreBtn.disabled = true;
      addScoreToLeaderboard(nameNow, score).catch(() => {});
    } else {
      saveScoreBtn.disabled = false;
      if (scoreStatus) {
        scoreStatus.textContent = 'Enter a name, then click Save score.';
        scoreStatus.classList.remove('error');
      }
    }

    qChoices.innerHTML = '';
    showModal();

    if (didWin && winAudio) {
      winAudio.currentTime = 0;
      winAudio.play().catch(() => {});
    } else if (!didWin && loseAudio) {
      loseAudio.currentTime = 0;
      loseAudio.play().catch(() => {});
    }

    if (didWin) {
      // final celebration
      confettiBurst();
    }
  }

  function restartGame() {
    stopGhosts();
    hideModal();

    score = 0;
    currentLevel = 0;
    gameActive = true;
    paused = false;

    createBoard(currentLevel);
    resetQuestionOrder();
    startGhosts();

    splash.style.display = 'none';
    startBtn.disabled = true;
    startBtn.textContent = 'Running';

    // Ensure BGM is running after a restart
    initBgm();
    setBgmDucked(false);
    syncBgmToState();
  }

  function handleKey(e) {
    if (!gameActive || paused) return;

    const oldIndex = pacmanCurrentIndex;
    let nextIndex = pacmanCurrentIndex;

    switch (e.key) {
      case 'ArrowLeft':
        pacmanRotation = 180;
        if (
          !squares[pacmanCurrentIndex - 1].classList.contains('wall') &&
          !squares[pacmanCurrentIndex - 1].classList.contains('ghost-lair')
        ) nextIndex = pacmanCurrentIndex - 1;
        if (pacmanCurrentIndex - 1 === 363) nextIndex = 391;
        break;
      case 'ArrowUp':
        pacmanRotation = 270;
        if (
          !squares[pacmanCurrentIndex - width].classList.contains('wall') &&
          !squares[pacmanCurrentIndex - width].classList.contains('ghost-lair')
        ) nextIndex = pacmanCurrentIndex - width;
        break;
      case 'ArrowRight':
        pacmanRotation = 0;
        if (
          !squares[pacmanCurrentIndex + 1].classList.contains('wall') &&
          !squares[pacmanCurrentIndex + 1].classList.contains('ghost-lair')
        ) nextIndex = pacmanCurrentIndex + 1;
        if (pacmanCurrentIndex + 1 === 392) nextIndex = 364;
        break;
      case 'ArrowDown':
        pacmanRotation = 90;
        if (
          !squares[pacmanCurrentIndex + width].classList.contains('wall') &&
          !squares[pacmanCurrentIndex + width].classList.contains('ghost-lair')
        ) nextIndex = pacmanCurrentIndex + width;
        break;
      default:
        return;
    }

    if (nextIndex !== pacmanCurrentIndex) {
      squares[pacmanCurrentIndex].classList.remove('pac-man');
      clearPacmanTransform(pacmanCurrentIndex);
      pacmanCurrentIndex = nextIndex;
      squares[pacmanCurrentIndex].classList.add('pac-man');
      setPacmanTransform(pacmanRotation);

      checkCollision();
      if (!gameActive) return;

      const ate = eatPelletIfPresent();
      if (ate === 'power') {
        // Question only on BIG pellets (power pellets)
        askQuestion();
      } else {
        // Regular pellets: no question, just progress
        checkWin();
      }
    } else {
      // still update facing direction
      if (oldIndex === pacmanCurrentIndex) setPacmanTransform(pacmanRotation);
    }
  }

  document.addEventListener('keydown', handleKey);

  // --- Start flow ---
  function startRun() {
    // User gesture: unlock audio/video + start the run
    initAudioContext();
    loadHtmlAudio();
    primeHtmlAudio();

    initBgm();
    startBtn.textContent = 'Restart';
    splash.classList.add('hidden');

    // Stop the title video once the game starts (saves CPU/GPU on Chromebooks).
    const titleVid = document.getElementById('titleVideo');
    if (titleVid && typeof titleVid.pause === 'function') {
      try { titleVid.pause(); titleVid.currentTime = 0; } catch (_) {}
    }

    restartGame();
    syncBgmToState();
  }

  startBtn.addEventListener('click', startRun);
  // Title screen START GAME
  if (titleStartLink) titleStartLink.addEventListener('click', (e) => { e.preventDefault(); startRun(); });

  // Safety: make sure modals start hidden even if CSS order changes.
  bonusOverlay.classList.add('hidden');
  modalOverlay.classList.add('hidden');

  // Pre-build board so it shows behind splash.
  createBoard(0);
  resetQuestionOrder();
  updateHud();
});
