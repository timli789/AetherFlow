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

const App = {
  state: {
    duration: 30,
    nounCount: 1,
    timeLeft: 30,
    nouns: [],
    round: 1,
    screen: "setup", // "setup" | "active" | "complete"
    nounsPool: [],
    timerId: null,
    isLoading: false,
  },

  async init() {
    // 1. Initialize noun pool from local storage or defaults
    try {
      const cached = localStorage.getItem("fagym_nouns_cache");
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

    // 2. Fetch full 5,287 nouns in background
    this.syncNouns();

    // 3. Bind UI events
    this.bindEvents();

    // 4. Initial view
    this.setScreen("setup");
  },

  async syncNouns() {
    try {
      const res = await fetch("/api/nouns");
      if (!res.ok) return;

      const data = await res.json();
      if (Array.isArray(data)) {
        const words = data
          .map((item) => (typeof item === "string" ? item : item.word ? item.word.trim() : ""))
          .filter((w) => w && w.length > 2)
          .map((w) => w.toLowerCase());

        const unique = [...new Set(words)];
        if (unique.length > 0) {
          this.state.nounsPool = unique;
          try {
            localStorage.setItem("fagym_nouns_cache", JSON.stringify(unique));
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn("Nouns sync info:", err.message);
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
      againBtn.addEventListener("click", () => this.setScreen("setup"));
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

    // Keyboard shortcuts: Space or Right Arrow for next, Escape for finish
    window.addEventListener("keydown", (e) => {
      if (e.target && ["SELECT", "INPUT"].includes(e.target.tagName)) return;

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
          this.setScreen("setup");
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

    this.state.nouns = this.getNouns(this.state.nounCount);
    this.state.timeLeft = this.state.duration;
    this.state.round = 1;

    this.setScreen("active");
    this.renderDrill();
    this.startTimer();
  },

  next() {
    this.state.nouns = this.getNouns(this.state.nounCount, this.state.nouns);
    this.state.timeLeft = this.state.duration;
    this.state.round += 1;

    this.renderDrill();
    this.startTimer();
  },

  finish() {
    this.clearTimer();
    const completeSummary = document.getElementById("complete-summary");
    if (completeSummary) {
      completeSummary.textContent = `complete. ${this.state.round} rounds.`;
    }
    this.setScreen("complete");
  },

  setScreen(screen) {
    this.state.screen = screen;
    if (screen !== "active") {
      this.clearTimer();
    }

    const setupEl = document.getElementById("screen-setup");
    const activeEl = document.getElementById("screen-active");
    const completeEl = document.getElementById("screen-complete");

    if (setupEl) setupEl.classList.toggle("hidden", screen !== "setup");
    if (activeEl) activeEl.classList.toggle("hidden", screen !== "active");
    if (completeEl) completeEl.classList.toggle("hidden", screen !== "complete");
  },

  renderDrill() {
    const roundIndicator = document.getElementById("round-indicator");
    const timerDisplay = document.getElementById("timer-display");
    const nounList = document.getElementById("noun-list");

    if (roundIndicator) {
      roundIndicator.textContent = `round ${this.state.round}`;
    }

    if (timerDisplay) {
      timerDisplay.textContent = this.formatTime(this.state.timeLeft);
    }

    if (nounList) {
      nounList.innerHTML = this.state.nouns.map((noun) => `<span>${noun}</span>`).join("");
    }
  },

  startTimer() {
    this.clearTimer();

    this.state.timerId = window.setInterval(() => {
      this.state.timeLeft = Math.max(0, this.state.timeLeft - 1);

      const timerDisplay = document.getElementById("timer-display");
      if (timerDisplay) {
        timerDisplay.textContent = this.formatTime(this.state.timeLeft);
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
