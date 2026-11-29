const DEFAULT_NOUNS = [
  "bridge",
  "candle",
  "forest",
  "window",
  "compass",
  "river",
  "pocket",
  "thunder",
  "mirror",
  "garden",
  "ladder",
  "cloud",
  "key",
  "island",
  "blanket",
  "clock",
  "mountain",
  "bottle",
  "shadow",
  "door",
  "feather",
  "ocean",
  "chair",
  "moon",
];

const ICONS = {
  reverse: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><polygon points="8,3 8,13 1,8" /><polygon points="15,3 15,13 8,8" /></svg>`,
  pause: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.5" height="11" /><rect x="9.5" y="2.5" width="3.5" height="11" /></svg>`,
  play: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><polygon points="4,2.5 13.5,8 4,13.5" /></svg>`,
  stop: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="10" height="10" /></svg>`,
  fastForward: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><polygon points="1,3 8,8 1,13" /><polygon points="8,3 15,8 8,13" /></svg>`,
};

const App = {
  state: {
    duration: 30,
    nounCount: 1,
    timeLeft: 30,
    nouns: [],
    history: [],
    historyIndex: 0,
    isPaused: false,
    screen: "setup", // "setup" | "active" | "complete"
    nounsPool: [],
    timerId: null,
    isLoading: false,
    reviewedWords: new Set(),
  },

  async init() {
    // 1. Initialize noun pool from review cache or defaults
    try {
      const cached = localStorage.getItem("fagym_review_nouns_cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.state.nounsPool = parsed;
        }
      }
    } catch (e) {}

    if (this.state.nounsPool.length === 0) {
      this.state.nounsPool = [...DEFAULT_NOUNS];
    }

    // 2. Fetch fresh unreviewed nouns in background
    this.syncNouns();

    // 3. Bind UI events
    this.bindEvents();

    // 4. Initial view
    this.setScreen("setup");
  },

  async syncNouns() {
    try {
      const res = await fetch(`/api/nouns?_=${Date.now()}`, {
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!res.ok) return;

      const data = await res.json();
      if (Array.isArray(data)) {
        const words = data
          .map((item) => (typeof item === "string" ? item : item.word ? item.word.trim() : ""))
          .filter((w) => w && w.length > 2)
          .map((w) => w.toLowerCase());

        const unique = [...new Set(words)].filter((w) => !this.state.reviewedWords.has(w));
        if (unique.length > 0) {
          this.state.nounsPool = unique;
          try {
            localStorage.setItem("fagym_review_nouns_cache", JSON.stringify(unique));
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn("[Review Mode] Nouns sync info:", err.message);
    }
  },

  async markNounsAsReviewed(words) {
    if (!Array.isArray(words) || words.length === 0) return;

    // Track locally so they don't reappear in this session
    words.forEach((w) => this.state.reviewedWords.add(w.toLowerCase()));
    this.state.nounsPool = this.state.nounsPool.filter((w) => !this.state.reviewedWords.has(w.toLowerCase()));

    try {
      localStorage.setItem("fagym_review_nouns_cache", JSON.stringify(this.state.nounsPool));
    } catch (e) {}

    try {
      const res = await fetch("/api/nouns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words }),
      });
      if (res.ok) {
        const result = await res.json();
        console.log(`[Review Mode] Marked as reviewed (${result.updatedCount || words.length}):`, words);
      } else {
        console.warn(`[Review Mode] Server returned ${res.status} while marking reviewed:`, words);
      }
    } catch (err) {
      console.warn("[Review Mode] Failed to mark reviewed in Supabase:", err.message);
    }
  },

  getNouns(count, previous = []) {
    const pool = this.state.nounsPool.length > 0 ? this.state.nounsPool : DEFAULT_NOUNS;
    const available = pool.filter((noun) => !previous.includes(noun));
    const source = available.length >= count ? available : pool;

    return [...source]
      .sort(() => Math.random() - 0.5)
      .slice(0, count);
  },

  bindEvents() {
    const logoBtn = document.getElementById("logo-btn");
    const startBtn = document.getElementById("start-btn");
    const backBtn = document.getElementById("back-btn");
    const nextBtn = document.getElementById("next-btn");
    const pauseBtn = document.getElementById("pause-btn");
    const timerDisplay = document.getElementById("timer-display");
    const timerWidget = document.getElementById("timer-widget");
    const finishBtn = document.getElementById("finish-btn");
    const timeSelect = document.getElementById("time");
    const nounsSelect = document.getElementById("nouns");

    if (logoBtn) {
      logoBtn.addEventListener("click", () => this.setScreen("setup"));
    }

    if (startBtn) {
      startBtn.addEventListener("click", () => this.start());
    }

    if (backBtn) {
      backBtn.addEventListener("click", () => this.back());
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => this.next());
    }

    if (pauseBtn) {
      pauseBtn.addEventListener("click", () => this.togglePause());
    }

    if (timerDisplay) {
      timerDisplay.addEventListener("click", () => this.togglePause());
    }

    if (timerWidget) {
      timerWidget.addEventListener("click", () => this.togglePause());
    }

    if (finishBtn) {
      finishBtn.addEventListener("click", () => this.finish());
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

    // Keyboard shortcuts: Space or Right Arrow for next, Left Arrow for back, P for pause/play, Escape for finish
    window.addEventListener("keydown", (e) => {
      if (e.target && ["SELECT", "INPUT"].includes(e.target.tagName)) return;

      if (e.key === " " || e.key === "ArrowRight") {
        if (this.state.screen === "active") {
          e.preventDefault();
          this.next();
        }
      } else if (e.key === "ArrowLeft") {
        if (this.state.screen === "active") {
          e.preventDefault();
          this.back();
        }
      } else if (e.key === "p" || e.key === "P") {
        if (this.state.screen === "active") {
          e.preventDefault();
          this.togglePause();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (this.state.screen === "setup") {
          this.start();
        } else if (this.state.screen === "active") {
          this.next();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.finish();
      }
    });
  },

  start() {
    const timeSelect = document.getElementById("time");
    const nounsSelect = document.getElementById("nouns");
    if (timeSelect) this.state.duration = Number(timeSelect.value) || 30;
    if (nounsSelect) this.state.nounCount = Number(nounsSelect.value) || 1;

    this.state.nouns = this.getNouns(this.state.nounCount);
    this.state.history = [this.state.nouns];
    this.state.historyIndex = 0;
    this.state.timeLeft = this.state.duration;
    this.state.isPaused = false;

    this.setScreen("active");
    this.renderDrill();
    this.updateControls();
    this.startTimer();

    // In Review Mode: mark presented words as reviewed in Supabase
    this.markNounsAsReviewed(this.state.nouns);
  },

  next() {
    if (this.state.historyIndex < this.state.history.length - 1) {
      this.state.historyIndex += 1;
      this.state.nouns = this.state.history[this.state.historyIndex];
    } else {
      const nextNouns = this.getNouns(this.state.nounCount, this.state.nouns);
      this.state.history.push(nextNouns);
      this.state.historyIndex = this.state.history.length - 1;
      this.state.nouns = nextNouns;
      // In Review Mode: mark newly generated words as reviewed in Supabase
      this.markNounsAsReviewed(this.state.nouns);
    }

    this.state.timeLeft = this.state.duration;
    this.renderDrill();
    this.updateControls();
    if (!this.state.isPaused) {
      this.startTimer();
    } else {
      this.updateTimerDisplay();
    }
  },

  back() {
    if (this.state.historyIndex <= 0) return;

    this.state.historyIndex -= 1;
    this.state.nouns = this.state.history[this.state.historyIndex];
    this.state.timeLeft = this.state.duration;
    this.renderDrill();
    this.updateControls();
    if (!this.state.isPaused) {
      this.startTimer();
    } else {
      this.updateTimerDisplay();
    }
  },

  togglePause() {
    if (this.state.screen !== "active") return;

    this.state.isPaused = !this.state.isPaused;
    if (this.state.isPaused) {
      this.clearTimer();
    } else {
      this.startTimer();
    }
    this.updateControls();
  },

  updateControls() {
    // 1. Back button: ALWAYS present, but non-functional (disabled) on first round (historyIndex <= 0)
    const backBtn = document.getElementById("back-btn");
    if (backBtn) {
      const isDisabled = this.state.historyIndex <= 0;
      backBtn.disabled = isDisabled;
      backBtn.setAttribute("aria-disabled", isDisabled ? "true" : "false");
      backBtn.setAttribute("title", isDisabled ? "No previous noun" : "Previous noun (Reverse)");
    }

    // 2. Pause/play button icon and state
    const pauseBtn = document.getElementById("pause-btn");
    if (pauseBtn) {
      pauseBtn.innerHTML = this.state.isPaused ? ICONS.play : ICONS.pause;
      pauseBtn.setAttribute("aria-label", this.state.isPaused ? "Play timer" : "Pause timer");
      pauseBtn.setAttribute("title", this.state.isPaused ? "Play timer" : "Pause timer");
    }

    // 3. Timer visual state & circular countdown widget
    const timerDisplay = document.getElementById("timer-display");
    const timerWidget = document.getElementById("timer-widget");
    if (timerWidget) {
      timerWidget.classList.toggle("paused", this.state.isPaused);
      timerWidget.setAttribute("title", this.state.isPaused ? "Click to continue timer" : "Click to pause timer");
    }
    if (timerDisplay) {
      timerDisplay.classList.toggle("paused", this.state.isPaused);
    }
  },

  finish() {
    this.clearTimer();
    this.state.isPaused = false;
    this.setScreen("setup");
  },

  setScreen(screen) {
    this.state.screen = screen;
    if (screen !== "active") {
      this.clearTimer();
      this.state.isPaused = false;
    }

    const setupEl = document.getElementById("screen-setup");
    const activeEl = document.getElementById("screen-active");

    if (setupEl) setupEl.classList.toggle("hidden", screen !== "setup");
    if (activeEl) activeEl.classList.toggle("hidden", screen !== "active");
  },

  renderDrill() {
    this.updateTimerDisplay();

    const nounList = document.getElementById("noun-list");
    if (nounList) {
      nounList.innerHTML = this.state.nouns.map((noun) => `<span>${noun}</span>`).join("");
    }
  },

  updateTimerDisplay() {
    const timerDisplay = document.getElementById("timer-display");
    if (timerDisplay) {
      timerDisplay.textContent = this.formatTime(this.state.timeLeft);
    }

    // Circular countdown progress
    const progressRing = document.getElementById("timer-ring-progress");
    const timerWidget = document.getElementById("timer-widget");
    if (progressRing) {
      const circumference = 125.66; // 2 * Math.PI * 20
      const totalDuration = this.state.duration || 30;
      const percentLeft = Math.max(0, Math.min(1, this.state.timeLeft / totalDuration));
      const offset = circumference * (1 - percentLeft);
      progressRing.style.strokeDashoffset = offset;
    }

    if (timerWidget) {
      timerWidget.classList.toggle("warning", this.state.timeLeft <= 5 && !this.state.isPaused);
    }
  },

  startTimer() {
    this.clearTimer();

    this.state.timerId = window.setInterval(() => {
      if (this.state.timeLeft > 1) {
        this.state.timeLeft -= 1;
        this.updateTimerDisplay();
      } else {
        // Timer ran out: automatically advance to a new session
        this.state.timeLeft = 0;
        this.updateTimerDisplay();
        this.next();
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
  },
};

document.addEventListener("DOMContentLoaded", () => {
  App.init();
});
