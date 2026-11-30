<p align="center">
  <img src="assets/banners/misery-engine/banner-1280x320.svg" alt="Misery Engine: a cursor chases a Confirm button that keeps dodging away. Machine learning that makes your experience worse, personally, for you." width="100%">
</p>

# 🎯 Misery Engine

> *Every app uses machine learning to make your experience smoother.
> Misery Engine uses machine learning to make it worse — personally, for you.*

<p align="center">
  <img alt="DIU Dev Meetup 2026: The Reverse Hackathon" src="assets/badges/hackathon.svg">
  <img alt="License: MIT" src="assets/badges/license.svg">
</p>
<p>
  <img alt="Vanilla JavaScript, ES modules" src="https://img.shields.io/badge/vanilla%20JS-ES%20modules-f7df1e?style=flat-square&logo=javascript&logoColor=black">
  <img alt="Zero runtime dependencies" src="https://img.shields.io/badge/runtime%20deps-0-3b38d1?style=flat-square">
  <img alt="No build step" src="https://img.shields.io/badge/build%20step-none-3b38d1?style=flat-square">
  <img alt="Thompson Sampling bandit" src="https://img.shields.io/badge/ML-Thompson%20Sampling-8f8cff?style=flat-square">
  <img alt="Tested with Vitest" src="https://img.shields.io/badge/tested%20with-Vitest-6e9f18?style=flat-square&logo=vitest&logoColor=white">
  <img alt="Privacy: no browser storage" src="https://img.shields.io/badge/privacy-no%20browser%20storage-12663f?style=flat-square">
  <img alt="Accessibility: keyboard, touch, reduced motion" src="https://img.shields.io/badge/a11y-keyboard%20%C2%B7%20touch%20%C2%B7%20reduced%20motion-12663f?style=flat-square">
</p>

**Theme:** The Reverse Hackathon
**Event:** DIU Dev Meetup 2026 (Devpost)
**Author:** Masud Ibn Musa ([@masudibnmusa](https://github.com/masudibnmusa))

<p align="center">
  <a href="https://misery-engine.vercel.app" target="_blank"><img alt="Try the live demo: misery-engine.vercel.app" src="assets/badges/demo.svg"></a>
</p>

🎥 **Demo video:** `<add YouTube link>`
📄 **Devpost submission:** `<add link>`

---

## 📖 Table of Contents

- [Overview](#-overview)
- [The Problem (and Our Anti-Solution)](#-the-problem-and-our-anti-solution)
- [How It Works](#-how-it-works)
- [Deliberately Violated UX Principles](#-deliberately-violated-ux-principles)
- [The Learning Algorithm](#-the-learning-algorithm)
- [The Frustration Autopsy](#-the-frustration-autopsy)
- [Safety & Privacy](#-safety--privacy)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Setup & Running Locally](#-setup--running-locally)
- [Debug Mode](#-debug-mode)
- [Testing](#-testing)
- [Environment Variables](#-environment-variables)
- [Deployment](#-deployment)
- [Challenges & Learnings](#-challenges--learnings)
- [AI Tools & Third-Party Acknowledgments](#-ai-tools--third-party-acknowledgments)
- [License](#-license)

---

## 🧠 Overview

**Misery Engine** is a fully functional meeting-booking app with one goal: to be as frustrating as possible **for you specifically**.

The task is simple — pick a date, pick a time, enter your name, confirm. A normal app gets you through it in about 10 seconds.

Misery Engine watches how you behave (how fast you click, how precisely you aim, when you hesitate, when you rage-click) and uses a **multi-armed bandit algorithm** to learn which annoyance tactics hurt you the most — then uses them more.

You **will** complete your booking. Eventually. And when you do, you get a **Frustration Autopsy**: a report showing exactly which tricks defeated you, which UX principle each one violated, and what good design would have done instead.

> **The point:** You can only break design rules this precisely if you understand them deeply. Misery Engine is a love letter to good UX, written in the language of bad UX.

---

## 🎭 The Problem (and Our Anti-Solution)

Modern products use A/B testing and machine learning to optimize *engagement* — learning what keeps each individual user hooked, clicking, and scrolling.

Misery Engine flips the objective function. Instead of maximizing comfort, it maximizes **frustration** — using the same kind of adaptive techniques real products use, but pointed in the opposite direction.

| Real products | Misery Engine |
|---|---|
| Learn what makes *you* stay | Learn what makes *you* suffer |
| Reward = engagement, conversions | Reward = rage clicks, hesitation, backtracking |
| Hide the optimization | Reveal it all in the Autopsy |

---

## ⚙️ How It Works

<p align="center">
  <img src="assets/diagrams/how-it-works.svg" alt="The Misery Engine loop: you try to book a slot, the engine observes your behaviour, the bandit picks the next annoyance, then measures your misery reward and feeds it back. When the booking completes, you get the Frustration Autopsy." width="100%">
</p>

1. **Intro:** A disclosure screen explains what is observed. Nothing starts until you click **Start**.
2. **Warm-up (7 s, or until your first Confirm click):** The interface behaves normally while the engine records your baseline behaviour.
3. **Attack phase:** The engine reacts to *hooks* — an idle tick every second, your cursor approaching Confirm, hovering over text to read it, leaving the name field, and each step of the Confirm pipeline (click → validate → submit). At each hook the bandit picks one eligible tactic, fires it, then keeps watching for 2.5 s to score your reaction.
4. **Adaptation:** Tactics that frustrate you more get chosen more often; others are still occasionally explored.
5. **Completion:** The booking always succeeds — every tactic has a hard cap on uses and duration.
6. **Autopsy:** A report explains everything that happened to you, and why. Then you can try the **Good Version** of the same flow.

### Signals observed (in-browser only)

| Signal | How it's detected |
|---|---|
| Rage click | 3+ clicks within 700 ms, all within 40 px of the first |
| Misclick | Clicking empty space within 60 px of a control, clicking a decoy, or picking "No" after a swap |
| Hesitation | Cursor moves less than 8 px for 1.5 s+ while not typing |
| Backtrack | Changing a chosen date/time, deleting 3+ characters at once, or cancelling a confirmation |
| Click speed & precision | Time between clicks; how close to the centre of a button you click |
| Cursor distance & scrolling | How much you roam around the page |
| Time on task | Extra time a tactic cost you beyond what a normal UI needs |

---

## 💥 Deliberately Violated UX Principles

The theme requires at least **three** deliberately violated UX principles. Misery Engine implements **eight**, each mapped to a specific, well-known principle.

| # | Tactic | What happens | Principle violated |
|---|---|---|---|
| 1 | **Drifting Button** | The Confirm button slides away when your cursor gets close (mouse only — never on touch or keyboard) | **Fitts's Law** — important targets should be large and easy to reach |
| 2 | **Label Swap** | A "Confirm your booking?" dialog swaps the position and colour of Yes and No as you approach | **Consistency & Standards** (Nielsen #4) |
| 3 | **Confirmation Spiral** | 2–4 dialogs: "Are you sure?" → "Really sure?" → "Sure-sure?" (speedrunners always get 4) | **Flexibility & Efficiency of Use** (Nielsen #7) |
| 4 | **Liar Loader** | Progress bar reaches 99%, then drops back to 40% — sometimes twice | **Visibility of System Status** (Nielsen #1) |
| 5 | **Vague Error** | Rejects a valid name with "Something is wrong. You know what you did." and outlines the whole card | **Help Users Recognize, Diagnose & Recover from Errors** (Nielsen #9) |
| 6 | **Shrinking Text** | The text you're reading shrinks 6% every half second (never below 70% or 11 px) | **Readability / Resize Text** (WCAG 2.2 SC 1.4.4) |
| 7 | **Amnesia Form** | Your name fades out and clears after you leave the field ("We tidied up your name field. You're welcome.") | **Error Prevention** (Nielsen #5) & **User Control** (Nielsen #3) |
| 8 | **Fake Disabled** | Confirm turns grey but still works; a bright "Continue →" decoy appears and does nothing | **Affordances & Signifiers** (Norman) |

Every tactic is **intentional, reversible, and harmless**. None of them are bugs. Each has a hard cap on uses and duration, and a `cleanup()` that restores the page exactly — tested for all eight.

---

## 🎰 The Learning Algorithm

Misery Engine uses a **multi-armed bandit** — the same family of algorithms used in real-world A/B testing and recommendation systems.

- **Arms:** The 8 annoyance tactics.
- **Action:** Fire one tactic.
- **Reward:** A normalized "misery score" computed from the user's reaction in the observation window after the tactic fires:

```
rage       = min(rage_clicks / 2, 1)        (÷ 1.5 for users who click fast at baseline)
hesitation = min(hesitation_ms / 4000, 1)
backtrack  = min(backtracks / 2, 1)
misclick   = min(misclicks / 3, 1)
time       = 1 − e^(−extra_ms / 6000)

misery = 0.30·rage + 0.20·hesitation + 0.20·backtrack + 0.15·misclick + 0.15·time   ∈ [0, 1]
```

- **Strategy:** Thompson Sampling with an ε-greedy fallback (ε = 0.1). Each tactic keeps a Beta(α, β) distribution, starting at Beta(1, 1). To choose, the engine samples θ from each eligible tactic's distribution and fires the highest. After scoring, it updates with the continuous reward: `α += misery`, `β += 1 − misery`. This naturally balances **exploration** (trying new tactics) and **exploitation** (using what works).
- **Unpredictability:** Ambient hooks only fire 60% of the time (Confirm-pipeline hooks 85%), with a 3.5 s cooldown between ambient tactics.
- **Implementation:** Gamma sampling by Marsaglia–Tsang and a seedable `mulberry32` PRNG, all implemented from scratch with no libraries.

Because the model is trained **per session, per user**, a fast clicker and a careful reader receive genuinely different experiences. Nothing carries over between sessions.

### User profiles

Your behaviour is also classified into a profile, used for taunts, the autopsy, and one adjustment (speedrunners always get the full confirmation spiral):

| Profile | Rule (first match wins) |
|---|---|
| The Speedrunner | Median time between clicks < 450 ms (4+ clicks) |
| The Overthinker | Hesitating > 25% of the time |
| The Sniper | Clicks land very close to button centres |
| The Wanderer | Cursor travels > 900 px/s, or 10+ scrolls |
| The Average Human | Everyone else |

---

## 🩺 The Frustration Autopsy

After the booking is confirmed, the user receives a report like this:

```
🩺 FRUSTRATION AUTOPSY
─────────────────────────────────────────────
Total time:          2m 47s   (normal app: ~10s)
Misery multiplier:   16.7×

Most effective weapon:  Drifting Button
  → Violated: Fitts's Law
  → Cost you: 41 seconds, 9 rage clicks

Runner-up:              Label Swap
  → Violated: Consistency & Standards
  → Caused 3 wrong clicks

Your profile: "The Speedrunner"
  You click fast, so we made you confirm everything.

[ See what good design would have done → ]
```

The full autopsy also includes a table of every tactic fired (times fired, mean misery score, principle) and **"What the AI learned about you"** — a bar chart of the bandit's posterior mean for all eight tactics. If the escape hatch triggered, it notes when the engine gave up. If you escaped before any tactic fired, you get a short version instead.

The **Good Version** is the same booking flow built properly:

- A large, stationary Confirm button, disabled only while the form is incomplete, with helper text saying what's missing
- Inline, specific validation next to the right field
- One click to book, no dialogs, and an **Undo** link for 5 seconds
- Stable text, consistent layout, visible focus states

It times you and shows the contrast — *"Done in 6.2 s. The evil version took you 2 m 47 s."* Each improvement has an **ℹ️ why** note linking it to the principle the evil version broke.

---

## 🛡️ Safety & Privacy

Frustration is the feature; harm is not.

- ✅ **No real-world actions.** Bookings are mock bookings. No real calendars, emails, or payments are touched.
- ✅ **Raw behaviour never leaves your browser.** All behavioural signals are kept in memory for the current session only. No `localStorage`, `sessionStorage`, IndexedDB, cookies, or analytics. With AI taunts on (the default), the app sends only the tactic ID and your profile label (worked out from your behaviour, e.g. `speedrunner`) to `/api/taunt`, at most once per tactic per page load. If a key is set, the server passes the tactic name and profile label to the configured AI provider. Set `USE_LLM_TAUNTS: false` for **zero** network requests after load. Tests check the request data and scan the code for storage and network use.
- ✅ **Minimal personal data.** The form only asks for a display name, which never leaves the page.
- ✅ **Disclosed upfront.** A notice on the start screen explains what the engine observes and why.
- ✅ **Always an exit.** A small "Skip to the good version" link is on screen throughout the booking, works on the first click, and no tactic touches it.
- ✅ **Escape hatch.** After 3 minutes — or 12 rage clicks, because by then you're genuinely upset — the engine gives up (*"Fine. You win."*), cleans up every tactic, and lets you finish normally.
- ✅ **Nothing irreversible.** Every tactic is capped and fully reversible.
- ✅ **Accessibility-aware.** Fully completable with mouse, keyboard only, or touch. Dialogs are focus-trapped and close with Escape. **Mercy Mode** disables the moving and shrinking tactics, and is forced on when your system asks for `prefers-reduced-motion`.

---

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript (ES modules) |
| Learning engine | Custom Thompson Sampling bandit (JavaScript, runs in-browser) |
| Behaviour tracking | Native DOM events (`pointermove`, `click`, `keydown`, `input`, `scroll`, focus) |
| Types | JSDoc + `// @ts-check`, no build step |
| Optional AI taunts | Vercel serverless function calling the Gemini API (or an OpenAI-compatible one) with native `fetch` (on by default; scripted lines are the fallback) |
| Tests (dev only) | Vitest + jsdom |
| Hosting | Vercel / Netlify / GitHub Pages |

No frameworks and no runtime dependencies were used on purpose: precise control over every pixel is needed to misbehave convincingly. The production site is plain static files.

---

## 📁 Project Structure

```
misery-engine/
├── index.html              # The one page: intro, booking, autopsy, good version
├── css/
│   ├── base.css            # Variables, layout, buttons, Mercy Mode
│   ├── booking.css         # Booking card, grids, form, toast, good version
│   ├── dialogs.css         # Modal dialogs (incl. the label swap)
│   ├── autopsy.css         # Autopsy report
│   └── debug.css           # Debug panel (only loaded with ?debug=1)
├── js/
│   ├── main.js             # Bootstrap, session lifecycle, Confirm pipeline
│   ├── state.js            # State machine: INTRO → WARMUP → ATTACK → (MERCIFUL) → AUTOPSY → GOOD
│   ├── config.js           # Every tunable constant
│   ├── booking/            # Booking model, view, accessible dialog helper
│   ├── engine/
│   │   ├── engine.js       # Orchestrator: hooks, firing rules, escape hatch, session log
│   │   ├── tracker.js      # Behavioural signal collection (in memory only)
│   │   ├── reward.js       # Misery score
│   │   ├── bandit.js       # Thompson Sampling
│   │   ├── profiles.js     # User profile classification
│   │   └── pointerHooks.js # Turns cursor position into engine hooks
│   ├── tactics/            # baseTactic.js helpers + one file per tactic
│   ├── autopsy/            # Report data (pure) + its view
│   ├── good/               # The Good Version
│   ├── taunts/             # Scripted lines + optional LLM picker
│   ├── debug/              # Live debug panel
│   └── util/               # PRNG + Beta sampling, math, clock, DOM helpers
├── api/
│   └── taunt.js            # (Optional) serverless LLM proxy
├── tests/                  # Vitest unit, tactic DOM, and end-to-end tests
├── .env.example            # Sample environment variables
├── package.json            # Dev dependencies and scripts only
├── project.md              # Full technical specification
├── LICENSE
└── README.md
```

---

## 🚀 Setup & Running Locally

### Prerequisites

- Any modern browser (Chrome, Firefox, Edge, Safari)
- [Node.js](https://nodejs.org/) 18+ *(only needed for the optional AI taunts or local dev server)*

### Option A — Quick start (scripted taunts, no API key)

```bash
git clone https://github.com/masudibnmusa/misery-engine.git
cd misery-engine
npm run dev        # same as: npx serve .
```

Then open `http://localhost:3000`.

> AI taunts are on by default, but this server can't run `/api/taunt`. Those requests fail and the app uses scripted taunts.

> Opening `index.html` directly won't work: browsers block ES modules over `file://`, so use a local server.

### Option B — With optional AI taunts

`USE_LLM_TAUNTS` is already `true` in `js/config.js`, so you only need a key and a server that can run `/api/taunt`:

```bash
cp .env.example .env        # then add your Gemini API key
npm install -g vercel
vercel dev
```

Open the URL shown in your terminal (usually `http://localhost:3000`).

The browser only ever sends `{ tacticId, profile }` to `/api/taunt` — never your name or raw behaviour. The profile is a label worked out from your behaviour. If the call fails, is slow (> 2.5 s), or no key is set, the app uses scripted taunts. **All core functionality works without AI.**

---

## 🔬 Debug Mode

Add `?debug=1` to the URL to open a live panel (bottom-right) for demos and development:

- Current state, profile, elapsed time, and escape-hatch countdown
- For each tactic: uses left, α, β, posterior mean, and the last sampled θ — watch them update as the bandit learns
- The last 10 fire records with their misery score broken into parts
- **Force fire** (arms a tactic for its next matching hook), **Trigger escape hatch**, and **Reset bandit**

Add `&seed=1234` for a reproducible run. In debug mode, `window.__misery` exposes the engine, bandit, tracker, and state machine in the console.

---

## 🧪 Testing

```bash
npm install
npm test
```

The suite (Vitest + jsdom) covers:

- **Bandit:** sampling accuracy, learning the best arm, exploration rate, determinism
- **Reward, tracker and profiles:** misery bounds and weights, rage-click / hesitation / backtrack detection, profile rules
- **Autopsy:** sorting, most effective / runner-up, multiplier, empty sessions
- **All eight tactics:** exact DOM restore on cleanup and abort, metadata, never touching the skip link
- **Engine:** caps, Mercy Mode, escape hatch (timeout and rage limit), force fire
- **End-to-end** against the real app: keyboard-only booking through to the autopsy and Good Version, the skip link, the debug escape hatch, and checks that taunt requests contain only the tactic and profile, and a scan for storage and network use outside the taunt module

`npm run format` runs Prettier.

---

## 🔐 Environment Variables

Only required for the optional AI taunt feature. See `.env.example`:

| Variable | Purpose |
|---|---|
| `LLM_API_KEY` | API key, read only on the server in `api/taunt.js` — never shipped to the browser |
| `LLM_PROVIDER` | `gemini` (default) or `openai-compatible` |
| `LLM_MODEL` | Model id. Defaults to `gemini-3.5-flash-lite` for Gemini; required for OpenAI-compatible providers |
| `LLM_BASE_URL` | Base URL, only for OpenAI-compatible providers |
| `LLM_TIMEOUT_MS` | Documentation only; the client's 2.5 s timeout lives in `js/config.js` |

The feature also needs `USE_LLM_TAUNTS: true` in `js/config.js` (the default).


---

## 🧗 Challenges & Learnings

### Designing a meaningful reward signal

Raw pointer data is noisy. One fast double-click looks like rage, and a pause to read looks like confusion. So no single signal decides the reward. The misery score blends five signals: rage clicks, hesitation, backtracks, misclicks and extra time. Each one is capped at 1 before weighting, so no single reaction can dominate. Each signal also needed a precise definition. A rage click is 3+ clicks within 700 ms inside a 40 px circle. Hesitation is less than 8 px of movement for 1.5 s while not typing. The score is only counted in the 2.5 s after a tactic fires, so the bandit learns from your reaction to *that* tactic, not from everything that happened before it.

The hardest part was fairness between users. A naturally fast clicker produces "rage" signals even when calm. The 7-second warm-up records your baseline, and people who already click fast have their rage score discounted (÷ 1.5).

### Annoying, not broken

The line I drew: **a tactic may slow you down, but it may never stop you.** In practice, that meant:

- Every tactic has a hard cap on uses and duration, and a `cleanup()` that restores the page exactly. A test checks this for all eight.
- The Drifting Button only reacts to a mouse. Keyboard and touch users can always reach Confirm.
- Text never shrinks below 70% or 11 px, so it stays readable.
- After 3 minutes or 12 rage clicks, the engine gives up (*"Fine. You win."*) and lets you finish normally.
- A "Skip to the good version" link is always visible, and no tactic is allowed to touch it.

Writing these guard rails took more work than writing the tactics themselves.

### Learning fast enough

A bandit usually needs hundreds of trials, but a session lasts about two minutes. Three choices made it work:

- **Thompson Sampling instead of plain ε-greedy:** the uncertainty in each Beta distribution explores on its own, so a few good results are enough to start favouring a tactic.
- **A continuous reward:** the update is `α += misery`, `β += 1 − misery`, not a win/lose coin flip, so every firing teaches the model something.
- **Many decision points:** an idle tick every second, cursor-near-Confirm, hover-to-read, leaving the name field, and every step of the Confirm pipeline all give the engine a chance to act and learn.

An ε of 0.1 keeps some exploration going, so one lucky early result can't lock the engine into a single tactic. The debug panel (`?debug=1`) made all of this visible: I could watch α, β and θ change live and tune the constants until the learning showed up within a single session.

### What bad design taught you about good design

To break a principle precisely, you have to understand exactly what it protects.

- **Fitts's Law** stopped being a formula once I watched people chase a moving button. The size of a target and how stable it stays are part of how usable it is.
- **Visibility of System Status** turned out to be about trust. A progress bar that lies once makes people doubt every progress bar after it.
- **Error Prevention** was the most painful to break. Losing typed input feels far worse than any delay.

Building the Good Version straight after the evil one made each fix obvious: a stationary button, inline errors, one click to book, and Undo instead of "Are you sure?". Most good UX is simply *not doing* one of these eight things.

---

## 🤖 AI Tools & Third-Party Acknowledgments

In line with the hackathon rules, significant use of AI tools and external resources is disclosed below.

### AI tools used

> **💡 The idea and core design are the author's own. The code was written by an AI coding assistant, based on that design.**

| Tool | How it was used |
|---|---|
| Claude | **Writing the code**, including debugging and test cases. Also used for brainstorming around the author's idea. |
| Chatgpt | Drafting and editing this README, and building its visuals: the animated banner, the "How It Works" diagram and the badges |

*All AI-written code was reviewed, integrated and tested by the author, who understands and can explain every part of it.*

### Third-party resources

| Resource | Use | License |
|---|---|---|
| Jakob Nielsen's 10 Usability Heuristics | Reference for the violated principles | — (reference only) |
| WCAG 2.2 | Accessibility reference (SC 1.4.4 Resize Text, reduced motion) | — (reference only) |
| Fitts's Law and Don Norman's affordances and signifiers | Reference for the Drifting Button and Fake Disabled tactics | — (reference only) |
| Marsaglia–Tsang gamma sampling and the `mulberry32` PRNG | Published algorithms, re-implemented without libraries in `js/util/` | Public algorithms |
| [Vitest](https://vitest.dev), [jsdom](https://github.com/jsdom/jsdom), [Prettier](https://prettier.io) | Dev-only testing and formatting; not shipped to the browser | MIT |
| [shields.io](https://shields.io) | Some README badges | CC0 |
| System fonts and emoji | All UI text; no web fonts, icon packs or images are loaded | — |

### Pre-existing work

None. Everything was built during the hackathon.

---

## 📜 License

This project is released under the [MIT License](LICENSE).

---

<p align="center">
  <i>Built with fun, by someone who knows exactly what good design looks like.</i><br>
  <b>Misery Engine</b> — DIU Dev Meetup 2026 · The Reverse Hackathon
</p>