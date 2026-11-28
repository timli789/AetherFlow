// Audio Synthesizer using Web Audio API
const SoundEffects = {
  ctx: null,

  init() {
    try {
      if (!this.ctx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.ctx = new AudioContextClass();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    } catch (e) {
      console.warn("SoundEffects init error:", e);
    }
  },

  playSubmit() {
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(440, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.08);

      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.12);
    } catch (e) {}
  },

  playComplete() {
    this.init();
    if (!this.ctx) return;

    try {
      const time = this.ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, index) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, time + index * 0.08);

        gain.gain.setValueAtTime(0, time + index * 0.08);
        gain.gain.linearRampToValueAtTime(0.08, time + index * 0.08 + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, time + index * 0.08 + 0.8);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(time + index * 0.08);
        osc.stop(time + index * 0.08 + 0.85);
      });
    } catch (e) {}
  }
};

// Fallback seed dictionary
const FALLBACK_NOUNS = [
  "bridge", "candle", "forest", "window", "compass", "river", "pocket", "thunder",
  "mirror", "garden", "ladder", "cloud", "key", "island", "blanket", "clock",
  "mountain", "bottle", "shadow", "door", "feather", "ocean", "chair", "moon",
  "anchor", "beacon", "canyon", "desert", "echo", "flame", "glacier", "harbor",
  "horizon", "jungle", "lantern", "meadow", "nebula", "oasis", "planet", "quasar",
  "temple", "valley", "voyage", "whisper", "zenith", "crystal", "prism", "summit"
];

// Main App Controller
const App = {
  state: {
    screen: "setup", // "setup" | "active" | "complete"
    duration: 30,
    nounCount: 1,
    timeLeft: 30,
    round: 1,
    nouns: [],
    nounsPool: [],
    timerId: null,
    hasPlayedZeroChime: false
  },

  async init() {
    // 1. Load initial cache or fallback
    try {
      const cached = localStorage.getItem("fagym_nouns_cache") || localStorage.getItem("aetherflow_nouns_cache_v2");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.state.nounsPool = parsed;
        }
      }
    } catch (e) {}

    if (this.state.nounsPool.length === 0) {
      this.state.nounsPool = [...FALLBACK_NOUNS];
    }

    // 2. Fetch full 5,287-word dictionary in background
    this.syncNouns();

    // 3. Bind UI elements
    this.bindEvents();

    // 4. Initial screen view
    this.setScreen("setup");
  },

  async syncNouns() {
    try {
      const response = await fetch("/api/nouns");
      if (!response.ok) return;

      const data = await response.json();
      if (Array.isArray(data)) {
        const words = data
          .map(row => (typeof row === "string" ? row : row.word ? row.word.trim() : ""))
          .filter(w => w.length > 2 && /^[a-zA-Z]+(?:[\s-][a-zA-Z]+)*$/.test(w))
          .map(w => w.toLowerCase());

        const uniqueWords = [...new Set(words)];
        if (uniqueWords.length > 0) {
          this.state.nounsPool = uniqueWords;
          try {
            localStorage.setItem("fagym_nouns_cache", JSON.stringify(uniqueWords));
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn("Background nouns sync note:", err.message);
    }
  },

  getNouns(count, previous = []) {
    const pool = this.state.nounsPool.length > 0 ? this.state.nounsPool : FALLBACK_NOUNS;
    const available = pool.filter(noun => !previous.includes(noun));
    const source = available.length >= count ? available : pool;

    return [...source]
      .sort(() => Math.random() - 0.5)
      .slice(0, count);
  },

  bindEvents() {
    const logoBtn = document.getElementById("logo-btn");
    const startBtn = document.getElementById("start-btn");
    const nextBtn = document.getElementById("next-btn");
    const finishBtn = document.getElementById("finish-btn");
    const againBtn = document.getElementById("again-btn");
    const timeSelect = document.getElementById("time");
    const nounsSelect = document.getElementById("nouns");

    if (logoBtn) {
      logoBtn.addEventListener("click", () => this.setScreen("setup"));
    }

    if (startBtn) {
      startBtn.addEventListener("click", () => this.start());
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => this.next());
    }

    if (finishBtn) {
      finishBtn.addEventListener("click", () => this.finish());
    }

    if (againBtn) {
      againBtn.addEventListener("click", () => this.again());
    }

    if (timeSelect) {
      timeSelect.addEventListener("change", (e) => {
        this.state.duration = Number(e.target.value) || 30;
      });
      this.state.duration = Number(timeSelect.value) || 30;
    }

    if (nounsSelect) {
      nounsSelect.addEventListener("change", (e) => {
        this.state.nounCount = Number(e.target.value) || 1;
      });
      this.state.nounCount = Number(nounsSelect.value) || 1;
    }

    // Keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      // Ignore if user is interacting with form controls directly
      if (e.target && ["SELECT", "INPUT", "TEXTAREA"].includes(e.target.tagName)) {
        if (e.key === "Escape") {
          e.target.blur();
        }
        return;
      }

      if (e.key === " " || e.key === "ArrowRight") {
        if (this.state.screen === "active") {
          e.preventDefault();
          this.next();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (this.state.screen === "setup") {
          this.start();
        } else if (this.state.screen === "active") {
          this.next();
        } else if (this.state.screen === "complete") {
          this.again();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        if (this.state.screen === "active") {
          this.finish();
        } else {
          this.setScreen("setup");
        }
      }
    });
  },

  start() {
    const timeSelect = document.getElementById("time");
    const nounsSelect = document.getElementById("nouns");
    if (timeSelect) this.state.duration = Number(timeSelect.value) || 30;
    if (nounsSelect) this.state.nounCount = Number(nounsSelect.value) || 1;

    this.state.round = 1;
    this.state.timeLeft = this.state.duration;
    this.state.nouns = this.getNouns(this.state.nounCount);

    this.setScreen("active");
    this.renderActiveDrill();
    this.startTimer();
    SoundEffects.playSubmit();
  },

  next() {
    this.state.nouns = this.getNouns(this.state.nounCount, this.state.nouns);
    this.state.timeLeft = this.state.duration;
    this.state.round += 1;

    this.renderActiveDrill();
    this.startTimer();
    SoundEffects.playSubmit();
  },

  finish() {
    this.clearTimer();
    const completeSummary = document.getElementById("complete-summary");
    if (completeSummary) {
      completeSummary.textContent = `complete. ${this.state.round} rounds.`;
    }

    this.setScreen("complete");
    SoundEffects.playComplete();
  },

  again() {
    this.clearTimer();
    this.setScreen("setup");
  },

  setScreen(screenName) {
    this.state.screen = screenName;
    if (screenName !== "active") {
      this.clearTimer();
    }

    const setupEl = document.getElementById("screen-setup");
    const activeEl = document.getElementById("screen-active");
    const completeEl = document.getElementById("screen-complete");

    if (setupEl) setupEl.classList.toggle("hidden", screenName !== "setup");
    if (activeEl) activeEl.classList.toggle("hidden", screenName !== "active");
    if (completeEl) completeEl.classList.toggle("hidden", screenName !== "complete");
  },

  renderActiveDrill() {
    const roundIndicator = document.getElementById("round-indicator");
    const timerDisplay = document.getElementById("timer-display");
    const nounList = document.getElementById("noun-list");

    if (roundIndicator) {
      roundIndicator.textContent = `round ${this.state.round}`;
    }

    if (timerDisplay) {
      timerDisplay.classList.remove("timer-warning");
      timerDisplay.textContent = this.formatTime(this.state.timeLeft);
    }

    if (nounList) {
      nounList.innerHTML = this.state.nouns
        .map(noun => `<span>${noun}</span>`)
        .join("");
    }
  },

  startTimer() {
    this.clearTimer();
    this.state.hasPlayedZeroChime = false;

    this.state.timerId = window.setInterval(() => {
      this.state.timeLeft = Math.max(0, this.state.timeLeft - 1);
      
      const timerDisplay = document.getElementById("timer-display");
      if (timerDisplay) {
        timerDisplay.textContent = this.formatTime(this.state.timeLeft);

        if (this.state.timeLeft === 0) {
          timerDisplay.classList.add("timer-warning");
          if (!this.state.hasPlayedZeroChime) {
            this.state.hasPlayedZeroChime = true;
            SoundEffects.playComplete();
          }
        } else {
          timerDisplay.classList.remove("timer-warning");
        }
      }
    }, 1000);
  },

  clearTimer() {
    if (this.state.timerId) {
      clearInterval(this.state.timerId);
      this.state.timerId = null;
    }
  },

  formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }
};

// Initialize on DOMContentLoaded
document.addEventListener("DOMContentLoaded", () => {
  App.init();
});
