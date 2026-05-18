# CM2 (Commitment Manager) — Install Guide for `fe-sandbox-product-1`

This bundle drops the full Commitment Manager from the Network Manager prototype into your `fe-sandbox-product-1` branch of `coreai` as a new top-tab called **CM2**.

The bundle is self-contained: all components, libs, data fixtures, styles, and a `CM2Tab.jsx` wrapper that wires everything together. Mount one component (`<CM2Tab />`) from your nav and you're done.

The Codespace at `/workspaces/coreai` isn't reachable from this machine, so the steps below assume you'll sync this directory across yourself (git, drag-and-drop into the VS Code Explorer pane, or `scp`).

---

## What's in the bundle

```
cm2-bundle/
├── INSTALL.md                          ← you're here
└── src/
    ├── components/
    │   ├── CM2Tab.jsx                  ← drop-in mount, wires fixtures
    │   ├── commitment-manager.jsx      ← the modal (≈200 KB, ~4400 LoC)
    │   ├── icons.jsx                   ← Icon.* SVG library + Spinner
    │   ├── confirm-modal.jsx           ← hold-to-confirm dialog
    │   ├── customer-insights.jsx       ← side panel (Activity + Briefs)
    │   ├── network-chat.jsx            ← "Ask about commitments" chat
    │   └── tasks-manager.jsx           ← Atlas tasks page (optional, see §6)
    ├── lib/
    │   ├── parse-commitment-llm.js     ← document parser (~2576 LoC)
    │   ├── sql-from-mapping.js         ← DuckDB SQL gen
    │   ├── duckdb-runner.js            ← DuckDB-WASM loader
    │   ├── commitment-health.js        ← health derivation
    │   ├── detect-implicit-commitments.js
    │   ├── atlas-commitment-actions.js ← Atlas hero cards (Opus + Sonnet)
    │   ├── customer-brief-llm.js       ← per-customer briefs (Opus)
    │   ├── network-chat-client.js      ← chat tool-use loop
    │   ├── network-chat-tools.js       ← 6 tools (query_loads, etc.)
    │   ├── network-chat-summaries.js   ← cached system-prompt context
    │   ├── reason-vocab.js             ← solver reason-code dictionary
    │   └── atlas-tasks.js              ← Atlas task bundler (optional)
    ├── data/
    │   ├── commitment-data.js          ← seed contracts (31 across 5 customers)
    │   ├── customer-data.js            ← customer roster
    │   ├── customer-insights-data.js   ← email/call interactions
    │   ├── load-data.js                ← synthesizes loads from JSON below
    │   ├── load-recommendations.json   ← solver feed (745 KB)
    │   ├── markets.js                  ← market-code → city/state/region
    │   ├── demo-implicit-loads.js      ← ⚠ delete before going live
    │   ├── network-data.js             ← consumed by NetworkChat tools
    │   └── fleets.js                   ← consumed by NetworkChat summaries
    └── styles/
        └── cm2.css                     ← full styles.css (296 KB; see §4)
```

---

## 1 — Copy files into your repo

Mirror the `src/` tree into your project. From the Codespace terminal:

```bash
# From inside /workspaces/coreai, after syncing this bundle to /tmp/cm2-bundle/
cp -R /tmp/cm2-bundle/src/components/*  src/components/
cp -R /tmp/cm2-bundle/src/lib/*         src/lib/
cp -R /tmp/cm2-bundle/src/data/*        src/data/
cp    /tmp/cm2-bundle/src/styles/cm2.css src/styles/
```

If `coreai` uses different directory names (e.g. `app/`, `components/`, `lib/`), pick a single canonical place for the bundle and **update the import paths inside each file** to match. Every file uses relative imports (`./icons.jsx`, `../lib/parse-commitment-llm.js`, `../data/commitment-data.js`) — keep the three-folder relationship (`components/ ↔ lib/ ↔ data/`) and nothing else needs editing.

---

## 2 — Install npm dependencies

From the Codespace terminal at the project root:

```bash
npm install \
  @anthropic-ai/sdk \
  @duckdb/duckdb-wasm \
  mammoth \
  react-markdown \
  remark-gfm \
  https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
```

Notes:
- `xlsx` ships from the SheetJS CDN, **not** the npm registry — paste the URL verbatim.
- The bundle was tested against React 19 but should work on 18.
- DuckDB-WASM is heavy (~30 MB unpacked). If you don't want to support large-file uploads, you can skip it and the small-file JS path still works — but you'll get a runtime error when a user uploads a workbook above the size threshold. Easier to just install it.

---

## 3 — Set the Anthropic API key

The Commitment Manager calls Claude for document parsing, Atlas hero cards, KPI narratives, customer briefs, and the embedded chat. All Claude clients read the key from one env var; **the variable name depends on your bundler**.

| Bundler | Env var | Where to set it |
|---|---|---|
| Vite | `VITE_ANTHROPIC_API_KEY` | `.env.local` at project root |
| Next.js | `NEXT_PUBLIC_ANTHROPIC_API_KEY` | `.env.local` at project root |
| Create React App | `REACT_APP_ANTHROPIC_API_KEY` | `.env.local` at project root |
| Webpack (custom) | whatever your DefinePlugin uses | n/a |

The bundle is written for Vite (`import.meta.env.VITE_ANTHROPIC_API_KEY`). **If you use Next.js or CRA, you must rename the read sites.** Find/replace across `src/lib/`:

```bash
# Next.js
grep -rl "import.meta.env.VITE_ANTHROPIC_API_KEY" src/lib/ src/components/ \
  | xargs sed -i '' 's/import\.meta\.env\.VITE_ANTHROPIC_API_KEY/process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY/g'

# CRA
grep -rl "import.meta.env.VITE_ANTHROPIC_API_KEY" src/lib/ src/components/ \
  | xargs sed -i '' 's/import\.meta\.env\.VITE_ANTHROPIC_API_KEY/process.env.REACT_APP_ANTHROPIC_API_KEY/g'
```

(On Linux/Codespaces, drop the empty `''` after `-i`.)

**Without the key, everything still loads** — Atlas cards fall back to static mocks, the uploader uses a mock parser, briefs are skipped, and chat works against tool dispatch with no LLM. The deterministic detector + manual approve flow work fine.

**Security:** The Anthropic clients construct with `dangerouslyAllowBrowser: true` because this was an internal demo. If `fe-sandbox-product-1` is going to anyone outside Optimal Dynamics, proxy the API through your backend instead — don't expose the key in the bundle.

---

## 4 — Import the CSS

Import `cm2.css` once, from your app entry (or directly from `CM2Tab.jsx` if you'd rather scope it). Recommended: import it from the top-level entry (e.g. `main.jsx`, `App.jsx`, or `_app.tsx`):

```jsx
// e.g. src/main.jsx or src/App.jsx
import "./styles/cm2.css";
```

This is the full original stylesheet (296 KB, ~10500 lines). It contains styles for every view in the original app — most are inert in CM2, but importing the whole file is the only way to **match the original visuals exactly** (per the previous question about fidelity). The relevant CSS prefixes are:

| Prefix | Used by |
|---|---|
| `cmt-*` | Commitment Manager root |
| `cc-hero-*` | Atlas hero cards inside CM |
| `cas-*` | Customer Activity Strip |
| `cip-*` | Customer Insights Panel |
| `nc-*` | Network Chat |
| `ccm-*` | Confirm Modal + Account Classification |
| `task-*`, `tasks-*` | Atlas tasks (only if you mount it — see §6) |
| `tt-*` | Tooltip |
| `tone-*` | Shared tone modifiers |
| `:root` vars, `.spinner`, base `body` rules | Required for the rest to work |

If `coreai` already has competing global styles (`body`, `:root` CSS vars, etc.), you may see conflicts. Two options:
1. **Scope the import:** wrap `cm2.css` in a CSS Module or `@scope` block keyed on the CM2 tab container. Quick and dirty but loses some root-level rules.
2. **Surgically trim:** use a script to keep only the prefixes above + the `:root` block + `.spinner` + the keyframes (`spinRotate`, `ttFade`, `cm-scrim-in`, `cm-drawer-in`, `ccHeroMetaPulse`, `ccHeroSkelShimmer`, `toastIn`). Risky — easy to miss something.

Start with the unmodified import; only trim if you hit visible conflicts.

The bundle also expects the **IBM Plex Sans** font. The original loads it via `<link>` in `index.html`:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600&display=swap" rel="stylesheet" />
```

Add these three tags to your `<head>` (or whatever the `coreai` equivalent is). Without them the layout still works but typography won't match.

---

## 5 — Wire the CM2 nav tab

`CM2Tab.jsx` is the only thing you need to mount. Pattern depends on your existing nav.

### If `coreai` uses state-based tab routing (like the original app):

```jsx
import CM2Tab from "./components/CM2Tab.jsx";

// in your nav config:
const TABS = [
  // ...existing tabs...
  { id: "cm2", label: "CM2" },
];

// in your tab renderer:
{activeTab === "cm2" && (
  <CM2Tab onClose={() => setActiveTab(DEFAULT_TAB)} />
)}
```

### If `coreai` uses React Router:

```jsx
// in your route config
import CM2Tab from "./components/CM2Tab.jsx";

<Route path="/cm2" element={<CM2Tab onClose={() => navigate("/")} />} />

// in your nav bar
<NavLink to="/cm2">CM2</NavLink>
```

### If `coreai` uses Next.js App Router:

```tsx
// app/cm2/page.tsx
"use client";
import CM2Tab from "@/components/CM2Tab.jsx";
import { useRouter } from "next/navigation";

export default function Cm2Page() {
  const router = useRouter();
  return <CM2Tab onClose={() => router.push("/")} />;
}
```

Then add a link in your top nav to `/cm2`.

`CM2Tab` accepts three optional props:
- `onClose: () => void` — called when the user clicks the modal's close button. Hook it to whatever navigates away from the CM2 tab.
- `logAction: (entry) => void` — forwarded to every action inside the modal. Default is a no-op.
- `showToast: (msg, opts?) => void` — confirmation toasts. Default is a no-op.

If you want toasts/audit to integrate with `coreai`'s existing systems, pass real implementations. If not, the modal still works.

---

## 6 — (Optional) Mount the Atlas Tasks page

`tasks-manager.jsx` is included because you asked for "all" optional pieces. It's a **separate page** that surfaces implicit-commitment candidates as Atlas task cards. Clicking a card calls `onReviewImplicitCommitment(candidate)` — your handler should switch to the CM2 tab and pass the candidate id through to the Commitment Manager's `initialReviewCandidateId` prop.

You don't have to mount this. If you skip it, the implicit-commitment review flow inside CM2 still works exactly the same — Atlas just won't have a separate landing page for the candidates.

If you do want it, mount it from a sibling tab (say "Tasks"). Wire it like this:

```jsx
import TasksManager from "./components/tasks-manager.jsx";
import { detectImplicitCommitments } from "./lib/detect-implicit-commitments.js";
import { LOAD_DATA } from "./data/load-data.js";
import { COMMITMENT_DATA } from "./data/commitment-data.js";

// derive implicit-commitment candidates from current contracts + loads
const candidates = detectImplicitCommitments({
  loads: LOAD_DATA.loads,
  contracts: contracts, // same array passed to CM2Tab
});

<TasksManager
  data={NETWORK_DATA /* if you have it, else pass a stub */}
  commitments={contracts}
  acceptedLoads={new Set()}
  dismissedLoads={new Set()}
  setAcceptedLoads={() => {}}
  setDismissedLoads={() => {}}
  launched={new Set()}
  launchAgent={() => {}}
  cellKey={(r, d) => `${r}:${d}`}
  actionableCell={() => false}
  logAction={() => {}}
  showToast={() => {}}
  implicitCommitments={candidates}
  onReviewImplicitCommitment={(c) => {
    // route to CM2 tab, pass c.id as the focus
    setReviewCandidateId(c.id);
    setActiveTab("cm2");
  }}
/>
```

The Tasks page has more prop surface area than CM2Tab because it was originally embedded in the bigger app with shared state. The stubs above are safe defaults.

`CM2Tab` will need a small change to accept `initialReviewCandidateId` from outside:

```jsx
// CM2Tab.jsx — adjust the prop list:
export default function CM2Tab({ initialReviewCandidateId = null, onClose = () => {}, ... }) {
  // ...
  return <CommitmentManager initialReviewCandidateId={initialReviewCandidateId} ... />;
}
```

---

## 7 — Verify

Once you've copied files, installed deps, set the env var, imported the CSS, and added the tab:

1. **`npm run dev`** — start your existing dev server. Build should succeed.
2. **Open `coreai`** — confirm your existing tabs still render unchanged.
3. **Click the new CM2 tab** — should see the Commitment Manager modal cover the page with:
   - Page header showing "Commitment Manager"
   - KPI tiles row
   - "Atlas: Top tasks" hero card (Atlas cards stream in if the key is set, else 4 static fallback cards)
   - Three sub-tabs: **Command Center**, **Contracts**, **Needs Review**
   - "Ask about commitments" chat input at the top of Command Center
4. **Click Contracts** — sortable table of ~31 seed contracts.
5. **Click any contract** — Detail view with inline `EditableField`s, lane table, change history.
6. **Click Needs Review** — should show 4 customer clusters from `demo-implicit-loads.js`. Click into one; Approve & create should open the new contract in the Detail view.
7. **Click the upload icon** — UploadModal opens. Drop a PDF/XLSX/CSV/DOCX. Without the API key, you get the mock parser; with the key, the real parse flow runs.
8. **Hover an Atlas hero card** — Sonnet streams a narrative explanation in the side rail (if API key set).
9. **Type in the chat** — should respond and stage `propose_actions` if relevant.

If any step fails, the most common causes are:
- Missing env var or wrong prefix (Atlas + chat + uploader fall back silently to mocks)
- CSS not imported (the modal renders unstyled)
- Import path mismatch (file copied but `import` paths don't resolve — check your `tsconfig.json` / `vite.config.js` `paths` aliases)
- DuckDB-WASM not installed (large file uploads error out)

---

## 8 — Notes & gotchas

- **Delete `src/data/demo-implicit-loads.js`** and remove the `import { DEMO_IMPLICIT_LOADS }` line + the `loads.push(...DEMO_IMPLICIT_LOADS)` call from `src/data/load-data.js` **before going live**. These exist purely to make Needs Review pop in demos against synthetic data.
- **Anthropic structured-output schema limits:** if you extend any Claude call, you'll hit 400s if you exceed 24 optional params tree-wide, or use `oneOf`/`anyOf`/`allOf`, or omit `additionalProperties: false`. Keep schemas flat.
- **No tests** ship with the original. Verification is manual.
- **In-session state:** dismissed Needs Review candidates and the Atlas refresh focus seed live in component memory and reset on reload. If that matters for your sandbox demos, persist via your store.
- **CSS conflicts:** if your existing styles set `:root` vars (`--bg`, `--text-dim`, etc.), the import order matters. Import `cm2.css` AFTER your base styles so its tokens win — or scope it (§4).
- **Fonts:** add the IBM Plex Sans `<link>` tags or typography will drift.

---

## TL;DR install commands

```bash
# 1. Copy bundle (assumes you've synced the bundle to /tmp/cm2-bundle)
cd /workspaces/coreai
cp -R /tmp/cm2-bundle/src/components/* src/components/
cp -R /tmp/cm2-bundle/src/lib/*        src/lib/
cp -R /tmp/cm2-bundle/src/data/*       src/data/
cp    /tmp/cm2-bundle/src/styles/cm2.css src/styles/

# 2. Install
npm install @anthropic-ai/sdk @duckdb/duckdb-wasm mammoth react-markdown remark-gfm \
  https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz

# 3. Env (Vite)
echo "VITE_ANTHROPIC_API_KEY=sk-ant-…" >> .env.local

# 4. Import CSS — add `import "./styles/cm2.css"` to your app entry

# 5. Wire nav — render <CM2Tab /> when your CM2 tab is active

# 6. Run
npm run dev
```
