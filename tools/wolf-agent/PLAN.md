# Wolf Agent – plan

A personal voice agent that runs on the home PC. You say the wake word, speak (in Czech), and it writes into
Wolf Notes or answers from them. It starts with notes and is built to gain more skills later.

Status: **plan**. The Wolf Notes side (API, tokens, activity log) is done: `supabase/migrations/0009_agent_api.sql`,
Settings → Personal agent.

---

## 1. Principles

1. **Don't trust the model.** The LLM is a small local model and *will* misunderstand. Safety comes from what
   it physically can't do, not from the prompt:
   - The Wolf Notes API is **insert-only**: no function can edit, move, rename or delete anything. The worst case
     is junk pages, which you delete in the app.
   - The token has **scopes** (`read`, `write`). The server applies **rate limits** (60 writes / 10 min, 300 / day).
     Every write is listed in Settings → Personal agent → "Added by the agent".
   - The **LLM never sees the token or IDs**. It calls Python tools with plain names. Python validates the
     arguments, resolves names to IDs and makes the HTTP call.
   - **Dictated text is saved verbatim** (the whisper transcript). The LLM decides *where* a note goes; it doesn't
     rewrite *what* you said, unless you explicitly ask it to ("shrň", "udělej z toho seznam").
   - Structural changes (a new notebook or section) need a spoken **confirmation**.
2. **Local only.** Audio, transcripts and notes are processed only on the PC. Supabase is the only network call.
3. **Doesn't get in the way.** Nothing heavy stays in VRAM when idle, so gaming still works.
4. **Extensible.** Capabilities are tool modules. A new capability that needs Wolf Notes data gets a new
   read-only or insert-only RPC with its own scope, never generic table access.

## 2. Target machine

Home PC: Windows 11, **RTX 5060 (8 GB VRAM)**, **24 GB RAM**. *(The work PC is not used.)*

| Component | Where | Memory |
|---|---|---|
| Wake word + VAD | CPU, always on | ~100 MB RAM |
| STT: faster-whisper large-v3-turbo, int8 | GPU | ~1.5 GB VRAM |
| LLM: gpt-oss-20b (Ollama) | GPU + RAM (MoE offload) | ~6 GB VRAM + ~7 GB RAM |

- STT and the LLM load on the first wake word and unload after `idle_unload_minutes` (Ollama `keep_alive`).
- **Blackwell (RTX 50xx)** needs CUDA 12.8+ builds. Pin recent versions of ctranslate2 / faster-whisper and
  Ollama, and verify on day 1 (milestone M0).
- Fallback LLM: `qwen3:8b`, entirely on the GPU: faster, but weaker at picking tools. Decide with the eval set (§8).

## 3. Architecture

```
 mic ─► wake word ─► record ─► VAD end-of-speech ─► STT (cs) ─► router ─┬─► fast path: "poznámka …" ─► add_note (no LLM)
        (openWakeWord)          (Silero)          (faster-whisper)       └─► agent: LLM + tools ─► tools ─► Wolf Notes API
                                                                                                    │
 feedback ◄── tray icon state · sound · toast with what was saved · (later) Czech TTS ◄─────────────┘
```

- **Process:** one Python 3.12 app with a tray icon, started at login (Task Scheduler).
- **Router:**
  - A transcript starting with a dictation keyword ("poznámka", "zapiš", "note") goes straight to `add_note`
    in the default inbox, without the LLM. This is the most reliable path and the most common one.
  - Everything else goes to the agent loop (at most 4 tool rounds, then it gives up and says so).
- **Push-to-talk:** a global hotkey (e.g. `Ctrl+Alt+Space`) as an alternative to the wake word. It's also the
  default while gaming or in a noisy room.

## 4. Components

| Part | Choice | Notes |
|---|---|---|
| Wake word | **openWakeWord** | Custom model "Hej Vlku", trained with its synthetic-speech notebook. Prototype with the built-in `hey_jarvis`. Tune `threshold`; log false triggers. |
| VAD | **Silero VAD** | End after ~800 ms of silence; max utterance length 60 s. |
| STT | **faster-whisper `large-v3-turbo`**, `int8_float16`, `language="cs"` | `initial_prompt` = campaign vocabulary (names of notebooks, sections, recent page titles from `agent_context`) so names like *Bohuslav* or *Lipnice* come out right. |
| LLM | **Ollama** + `gpt-oss:20b` | OpenAI-compatible `/v1/chat/completions` with `tools`. Temperature 0.2. Czech system prompt. |
| Tray / UI | `pystray` + Windows toasts | States: idle · listening · thinking · error. Menu: pause listening, push-to-talk only, open log, quit. |
| Audio I/O | `sounddevice` | 16 kHz mono. Short "ding" sounds for wake / done / error. |
| TTS (later) | **Piper**, Czech voice | For spoken answers to questions. v1 answers with a toast. |
| Secrets | `keyring` (Windows Credential Manager) | The token is never in a file or the repo. `config.toml` holds only non-secret settings. |

## 5. Wolf Notes API (implemented)

`POST {SUPABASE_URL}/rest/v1/rpc/<function>`
Headers: `apikey: <anon key>` and `Content-Type: application/json`.
Body: a JSON object with `p_token` plus the parameters.
Settings → Personal agent → New token shows the URL, the anon key and a test `curl`.

| Function | Scope | Params | Returns |
|---|---|---|---|
| `agent_whoami` | any | – | `{token_name, scopes, created_at}` |
| `agent_context` | read | – | `{notebooks:[{id,title,kind,sections:[{id,title,role,pages:[{id,title,parent_id,tags,created_at,updated_at}]}]}]}` |
| `agent_search` | read | `p_query`, `p_limit` (≤50, default 10) | `[{id,title,notebook,section,snippet,updated_at}]` (hits marked «…») |
| `agent_read_page` | read | `p_page_id` | `{id,title,notebook,notebook_id,section,section_id,parent_id,tags,text,created_at,updated_at}` (plain text) |
| `agent_create_notebook` | write | `p_title` | `{id,title,url}` |
| `agent_create_section` | write | `p_notebook_id`, `p_title` | `{id,title,url}` |
| `agent_create_page` | write | `p_section_id`, `p_title`, `p_text`, `p_parent_id?` | `{id,title,url}` (`url` is relative, e.g. `/p/<id>`) |

- **Text format (`p_text`, ≤ 50 000 chars):** markdown-lite.
  - `# ` / `## ` / `### ` headings, `- ` bullets, `1. ` numbered items, `- [ ] ` / `- [x] ` checklist items.
  - A blank line starts a new paragraph; a single newline is a line break.
  - `#word` becomes a page tag.
  - No inline formatting, links or images.
- **"Add to an existing page"** = create a **sub-page** under it (`p_parent_id`). Nothing existing is modified.
- **Errors:** HTTP 401 invalid token · 403 missing scope · 404 not found · 429 rate limit · 400 bad input.
  The body is `{code, message}`.
- **Campaign hints:** notebooks with `kind = "campaign"` have sections with a `role`
  (`info`, `characters`, `locations`, `items`, `sessions`, `maps`). "Zapiš do sezení" means the section with
  `role = "sessions"`, whatever it's called.

## 6. Agent design

### Tools exposed to the LLM (names, never IDs)

| Tool | Args | Does |
|---|---|---|
| `add_note` | `text`, `notebook?`, `section?`, `title?`, `under_page?` | Creates a page. No target given → the default inbox (config: notebook "Agent" › section "Poznámky", created on first use). `under_page` → a sub-page. No title → the first words of the text plus the date. |
| `search_notes` | `query` | Top 5 hits: title, path, snippet. |
| `read_page` | `title` | Plain text of the best match, cut to ~4 000 chars for the context window. |
| `list_structure` | `notebook?` | Notebooks or sections and page titles, compact. |
| `create_section` | `notebook`, `title` | **Asks for confirmation first.** |
| `create_notebook` | `title` | **Asks for confirmation first.** |

### Python does the hard parts

- **Name resolution:** fuzzy-match names against a cached `agent_context` (refreshed every 60 s and after each
  write), ignoring diacritics and case, plus campaign roles ("sezení" → `role: sessions`, "postavy" → `characters`).
  - One clear match → use it.
  - Several matches → ask back ("Myslíš kampaň Lipnice, nebo sešit Lipnice – poznámky?").
  - None → say so. Never invent a target.
- **"Last session":** the newest page (by `created_at`) in the `sessions` section of the named or only campaign.
- **Validation:** length caps, an empty-text check, and the dictated text must actually come from the transcript.
  Python passes the transcript as the source; the LLM may only pick the target and title, unless you asked for a
  summary.
- **Feedback:** a toast "Uloženo: Kampaň › Sezení › Sezení 12 – Doplněk" that opens the page in the browser
  (`https://wolf-notes.vercel.app` + `url`).
- **Local log:** a JSONL file with every transcript, LLM tool call and API response. This is for debugging and for
  growing the eval set. It stays only on the PC.

### System prompt (sketch)

Czech. It covers:
- what the agent is;
- that it can only add, never change;
- that it must call tools rather than claim it did something;
- to ask when unsure;
- to answer in one short sentence.

It also includes today's date and a compact list of notebooks and campaigns.

## 7. Project layout

```
tools/wolf-agent/
  PLAN.md
  pyproject.toml           # pinned deps; `uv` or pip
  config.example.toml      # wake word, hotkey, models, default inbox, idle unload…
  wolf_agent/
    __main__.py            # tray app entry
    config.py
    audio/{wakeword,vad,recorder,stt}.py
    router.py              # fast path vs agent
    agent.py               # LLM loop, tool dispatch, confirmations
    llm.py                 # Ollama client
    wolf_api.py            # typed client for the RPCs above (+ context cache, name resolution)
    tools/{base,notes}.py  # tool registry; new skills = new modules
    ui/{tray,toast,sounds}.py
  evals/commands.jsonl     # Czech command → expected tool call
  tests/
```

## 8. Milestones

| # | Result | Done when |
|---|---|---|
| M0 | Environment | Ollama + gpt-oss-20b answers; faster-whisper transcribes a Czech WAV on the GPU; token from Settings passes `agent_whoami`. |
| M1 | Text agent (CLI) | `python -m wolf_agent --text "zapiš do sezení Lipnice, že mlynář dluží 20 grošů"` creates the right sub-page. Eval set of ~30 commands; ≥ 90 % correct tool and target. Compare gpt-oss-20b and qwen3:8b. |
| M2 | Push-to-talk | Hotkey → speak → saved, with a toast. Latency from the end of speech to saved: < 4 s. |
| M3 | Wake word | "Hej Vlku" custom model; < 1 false trigger per hour with normal room noise or a game running. |
| M4 | Daily use | Tray app, autostart, idle unload, pause, sounds, local log. |
| M5 | Session scribe | "Hej Vlku, nahrávej sezení" records the whole game session. When stopped, whisper transcribes it, the LLM writes a summary and creates a page in the campaign's `sessions` section (summary first, full transcript as a sub-page). |

## 9. Later skills (ideas)

Each skill is a tool module. If it needs new Wolf Notes data, it gets a new narrow RPC and scope.

- **Answer questions from notes:** "Co dluží mlynář?" → search plus read → a spoken answer (Piper TTS).
- **Session scribe** (M5), **NPC quick capture** ("nová postava: Bohuslav, loupeživý rytíř…" → a page in the
  `characters` section, using the generator page layout).
- **Encounter helper:** add a combatant or monster to the campaign's encounter. This needs an insert-only RPC.
  Dice stay real: the agent only *says* what to roll (project rule).
- **Music cue:** "pusť hudbu do hospody". The player lives in the browser, so this needs a small bridge
  (e.g. a realtime channel the open app listens to); design it later.
- **PC helpers** unrelated to Wolf Notes (timers, reminders, opening apps): purely local tools.

## 10. Open questions

- Wake word: "Hej Vlku" vs. something more distinctive (fewer false triggers)?
- Default inbox location and name.
- Should LLM-made notes (summaries) also keep the raw transcript? Proposed: yes, as a final "Přepis:" paragraph.
- Should the agent's pages be marked in the app (an icon)? The activity log covers it for now.
- The app doesn't live-refresh: agent pages appear in the sidebar on refocus (≥ 30 s) or via Refresh in Settings.
