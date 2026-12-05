# QuoteCraft

Client brief → scope & risk analysis → milestone cost table → ready-to-send proposal → PDF / Markdown / JSON export.
Ek freelancer-friendly SaaS-style workspace, jo bina API key ke bhi poora kaam karta hai.

## Run karein

ES modules use karne ki wajah se app ko HTTP server se chalayein (file:// se browser module load block karta hai):

```bash
# Python 3
python -m http.server 8000

# ya Node (koi bhi static server)
npx serve .
```

Phir browser mein kholein: **http://localhost:8000**

Koi build step, dependency ya npm install nahi chahiye.

## Features

- **Split-screen workspace** — left: brief, project type, complexity, currency, hourly rate, AI engine; right: live output tabs.
- **Tab 1 — Scope & Risk**: executive summary, severity-tagged hidden risks, clarifying questions, guardrail assumptions.
- **Tab 2 — Milestones & Cost**: editable phase names, hours aur deliverables; totals turant recalculate hote hain.
- **Tab 3 — Proposal**: editable Markdown draft with client name / prepared-by / valid-until fields aur copy button.
- **AI + Fallback**: OpenAI ya Gemini key sessionStorage mein (tab band karte hi chali jaati hai). Key na ho ya network fail ho to rule-based keyword engine automatically chal jata hai.
- **Persistent history**: localStorage mein projects (title, date, quote); load / edit / delete / delete all.
- **Exports**: print dialog se clean A4 quote PDF (`@media print`), `.md`, `.json`.
- **Shortcuts**: `Ctrl/Cmd + Enter` analyse, `Ctrl/Cmd + S` save, drawer ke liye `Esc`.
- **Edge cases**: 60k char (~10k words) truncation, corrupt localStorage safe fallback, API/network timeouts, error toasts, XSS-safe rendering, mobile responsive layout.

## AI integration notes

Browser se direct provider calls kabhi-kabhi **CORS** ki wajah se block hoti hain (especially Gemini). App aise case mein clear error batata hai aur fallback engine par chala jata hai — crash nahi hota. Production deployment ke liye apna chhota server-side proxy banana best practice hai.

Supported defaults:

| Provider | Model | Key format |
| --- | --- | --- |
| OpenAI | `gpt-4o-mini` | `sk-…` |
| Gemini | `gemini-2.0-flash` | `AIza…` |

Model dropdown mein aur options bhi hain; woh editable list hai.

## File structure

```
index.html          App shell / semantic markup
styles.css          SaaS theme, responsive layout, print stylesheet
src/analyzer.js     Rules engine + AI calls + normalization + proposal drafting
src/storage.js      localStorage / sessionStorage safe wrappers
src/exporter.js     Markdown, JSON, clipboard, print-ready quote document
src/ui.js           State management, rendering, events, keyboard shortcuts
samples/sample-brief.txt   Demo brief for quick testing
```

## Quick demo

1. `samples/sample-brief.txt` ka content paste karein.
2. Project type = **E-Commerce**, Complexity = **Standard**, Rate = **£75**.
3. **Analyse project** dabayein (ya `Ctrl+Enter`).
4. Tabs dekhein, phase hours edit karein, proposal tweak karein.
5. **Save project**, phir **Print / PDF** ya **Markdown** export karein.
