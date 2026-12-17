# 🐇 RPG Dungeons — The Rabbit Hole

<img width="2720" height="1530" alt="Gemini_Generated_Image_39c7dda333295b3c" src="https://github.com/user-attachments/assets/db6dbb80-b3ac-4bde-b9d1-f8fc3d1338d9" />

*A playable character-creation workshop built around a personal roguelike dungeon crawler and gacha companion system inside SillyTavern.*

More than a gacha mini-game, **RPG Dungeons** turns every character chat into a living cast workshop: it forges **six themed rabbit holes, six signature relics, and six bespoke companions** fitted to your setting and creative notes — then lets you play alongside them in branching roguelike dives and turn-based combat before exporting your favorites straight into SillyTavern as full characters or lorebook entries.

- **🃏 Character Workshop First.** Shape cast gender, adult age range, setting, appearance, and naming notes; unlock companion story chapters and chronicles through play; and export finished characters with generated portraits directly into SillyTavern.
- **🕳️ Playable Roguelike & Gacha Loop.** Descend into persistent dungeons tied to your active world, earn summon tickets and shards, awaken companions through pulls, and command your squad in tactical Abyss encounters.
- **💬 Roleplay Untouched.** Everything lives in its own dedicated window alongside your story — nothing is injected into your main roleplay prompt.

![version](https://img.shields.io/badge/version-4.9.2-8a2c23) ![languages](https://img.shields.io/badge/UI-English%20·%20Русский-b8902f)

---

## 📦 Getting Started

1. In SillyTavern, go to **Extensions → Install Extension** and paste this repository's URL (or install via the Tavern RPG Suite hub).
2. Open a chat and connect any OpenAI-compatible API endpoint — cloud APIs or local servers (such as KoboldCpp, llama.cpp, or LM Studio).
3. Click the **🐇 rabbit button** in the corner to forge your world and cast.

The first dive builds a character-specific dream with its own dungeons, relics, and companion roster — automatically separated per character and shared smoothly across solo and group chats.

---

## 📖 Character Creation, Dossier & Direct SillyTavern Export

Every companion is created as a playable character seed you can develop over time and take anywhere in SillyTavern:

- **👥 Cast & Creative Direction.** Choose a mixed cast, adult men only (*Otome*), or adult women only (*Gal game*), select an adult age bracket (18–25, 18–32, or 18–45), and add custom setting, era, look, or naming notes before forging.
- **📚 Progressive Story & Chronicle.** Opening a companion's **Dossier** generates chapters on demand as you unlock them, along with an ongoing chronicle of dives and milestones.
- **🗂️ Multiple Export Formats.** Export any companion as a compact **W++ profile**, a **full PList / example-dialogue card**, a **ready-to-import SillyTavern PNG V2 character card** (embedding your generated portrait), or a **World Info / Lorebook entry** injected cleanly into the lorebook of your choice.
- **🎨 On-Demand Reforging.** Regenerate looks, portraits, artifacts, or missing chapters per character whenever you want to refine a design.

---

## 🕳️ Personal Roguelike Dives

Each expedition unfolds in **four-scene stretches** shaped by previous turns and your character's persistent world:

- **🧭 Hidden Tempers.** Every rabbit hole reacts differently to caution, daring, relics, and companion intervention — learn what each dive rewards or punishes as you go deeper.
- **💗 Nerve & Retries.** Nerve drains step by step and drops sharply on mistakes; spend Nerve to retry a critical check or push onward.
- **🤝 Companion & Relic Synergy.** Call on teammates for specialized interventions or bring levelled relics to open sealed options. Companion ultimates can shift a dive once per run, while fallen teammates step back until you surface.
- **🕯️ Persistent Traces & Extraction.** Each hole remembers past expeditions and leaves traces behind. Decide at checkpoints whether to extract with your haul or risk deeper floors for larger rewards.

---

## ✨ Gacha Summons, Relics & Abyss Battles

<img width="772" height="749" alt="Screenshot_11" src="https://github.com/user-attachments/assets/336258b3-d8fa-4544-b016-272d8d852887" />

Between dives, progress feeds directly back into your roster and character development:

- **✨ Summon** — spend tickets earned from dives to recruit companions from rarity tiers with built-in pity protection; duplicates awaken companions and unlock new story chapters.
- **🔮 Relics** — upgrade signature relics with shards to strengthen dungeon paths and party combat bonuses.
- **⚔️ Abyss** — lead your active party through escalating turn-based battles using basic attacks, defensive or utility skills, and charge-up ultimates.

---

## 🖼️ Character Portraits

Portraits are **off by default**. Enable them under **🖼️ Character portraits** to illustrate companions for their dossier, battles, and exported PNG cards.

### ☁️ Cloud Generation

Choose the request format that matches your provider:

| Format | For |
|---|---|
| OpenAI Images (`/images/generations`) | OpenAI, NavyAI and most compatible proxies |
| OpenRouter / chat image | Gemini and Grok image models |

### 🖥️ Local Generation — ComfyUI

Start ComfyUI with CORS enabled:

```bash
python main.py --enable-cors-header http://127.0.0.1:8000
```

Choose **ComfyUI** as the image type, enter your server address (usually `http://127.0.0.1:8188`) and click **🔌 Check**.

Models, LoRAs, samplers and schedulers are read directly from ComfyUI — no need to enter them manually.

- **⚙️ Automatic workflow** — builds the graph from your settings using core nodes only.
- **✨ Second pass** — upscales and refines the image for sharper faces and eyes.
- **🧩 Custom workflow** — paste a workflow exported with **Save (API Format)**.

Supported placeholders: `%prompt%`, `%negative%`, `%seed%`, `%width%`, `%height%`, `%ckpt%`, `%lora%`, `%lora_strength%`.

If **Character Lens** is already configured with ComfyUI, its address is detected automatically. Character Lens is optional.

If generation fails, the extension retries when a retry may help. The reason for the failure appears in the companion's dossier.

---

## ⚙️ Good to Know

- **💬 Separate from roleplay.** Nothing is injected into your main chat prompt.
- **🔑 API & Local Models.** Works with both cloud endpoints and local OpenAI-compatible servers. Leave the API key empty to reuse a configured key from another Tavern RPG Suite extension. **Test connection** checks `/models` without spending tokens.
- **🧩 Tavern RPG Suite Integration.** Exposes an optional suite bridge (`window.RPG.dungeons`) so companion extensions and suite navigation work together cleanly while keeping **RPG Dungeons** fully standalone.
- **🌐 Languages & Translations.** Supports **English** and **Русский**, with an optional split setting to let the AI write in a separate language. Localization strings are cleanly isolated in [`locales/en.js`](locales/en.js) and [`locales/ru.js`](locales/ru.js) alongside a central [`LANGUAGES`](locales/i18n.js) registry for easy community translations.
- **💾 Progress and storage.** Progress is saved in SillyTavern's extension settings per character. Generated portraits are stored in browser IndexedDB so SillyTavern settings stay lightweight.
- **🎵 Sound.** Synthesized on the fly and disabled by default.

---

## ✨ Screenshots

<img width="1909" height="874" alt="Screenshot_12" src="https://github.com/user-attachments/assets/93d3e191-7e63-47ca-8899-9f6d687d37fb" />
