# Summarizer API Playground

An interactive, **zero-build** proof-of-concept for exploring the browser
**[Summarizer API](https://developer.mozilla.org/en-US/docs/Web/API/Summarizer_API)** —
part of Chrome's **built-in AI** family, powered by the on-device **Gemini Nano**
model. Everything runs locally in the browser; **no text ever leaves your
machine** and there are no server calls or API keys.

> Single-page playground: exercise every configurable dimension of the API and
> watch exactly what happens in a live event log.

---

## What it demonstrates

| Capability | API surface exercised |
| --- | --- |
| Feature detection | `'Summarizer' in self` |
| Availability | `Summarizer.availability(options)` → `unavailable` / `downloadable` / `downloading` / `available` |
| Model download + progress | `create({ monitor })` + `downloadprogress` event (live progress bar) |
| Summary **type** | `key-points`, `tldr`, `teaser`, `headline` |
| Output **format** | `markdown`, `plain-text` |
| Summary **length** | `short`, `medium`, `long` |
| Performance **preference** | `auto`, `speed`, `capability` |
| Session vs. per-call context | `sharedContext` + per-call `context` |
| **Batch** summarization | `summarizer.summarize()` |
| **Streaming** summarization | `summarizer.summarizeStreaming()` (incremental chunks) |
| Multilingual | `expectedInputLanguages`, `outputLanguage`, `expectedContextLanguages` (`en`, `es`, `ja`, `de`, `fr`) |
| Input budget | `summarizer.measureInputUsage()` + `summarizer.inputQuota` |
| Cancellation | `AbortSignal` (Abort button) |
| Cleanup | `summarizer.destroy()` |
| Comparison mode | Same input across a `type × length` grid |
| Observability | Timestamped event log + normalized error messages |

---

## Requirements

The Summarizer API only works in a supported **Chrome** build. See the
[hardware requirements](https://developer.chrome.com/docs/ai/get-started#hardware):

- **Chrome 138+** on desktop — Windows 10/11, macOS 13+ (Ventura), Linux, or
  Chromebook Plus. _Not_ available on Android/iOS or in Web Workers.
- **~22 GB** free disk space on the volume holding your Chrome profile.
- **GPU** with **> 4 GB VRAM**, _or_ **CPU** with 16 GB RAM and 4+ cores.
- A **secure context** — served over `https://` or `http://localhost`.
- **User activation** (a click) before the first model download.

The first time any site uses the API, Chrome downloads Gemini Nano (this can
take a while). The Playground shows a progress bar during the download.

---

## Run it locally

The API needs a secure context, and `http://localhost` qualifies. This project
uses [`live-server`](https://www.npmjs.com/package/live-server) for a
zero-config static server with live reload.

```bash
# from the repo root
npm install       # installs live-server (dev dependency only)
npm start         # serves at http://localhost:8080 and opens a browser
```

Then open **http://localhost:8080** in **Chrome 138+**.

No install alternative:

```bash
npx live-server --port=8080
# or any static server, e.g.  python -m http.server 8080
```

### Enable the model on localhost

On a fresh machine you may need to turn on the on-device model:

1. Visit `chrome://flags/#optimization-guide-on-device-model` → **Enabled**.
2. Visit `chrome://flags/#summarization-api-for-gemini-nano` → **Enabled**.
3. **Relaunch** Chrome.
4. Confirm status at `chrome://on-device-internals` (Model Status tab).

(Flag names can vary by Chrome version; on recent stable builds the API may be
enabled by default.)

---

## Using the Playground

1. **Diagnostics** — confirms feature detection, secure context, user
   activation, and current availability. Use **Re-check availability** after
   changing languages, since availability depends on the requested combination.
2. **Configuration** — pick `type`, `format`, `length`, optional `preference`,
   `sharedContext`, and language expectations. The hint shows the expected
   output size.
3. **Session** — click **Create / recreate session** (watch the download bar on
   first run). Changing config marks the session stale until you recreate it.
4. **Input** — load a bundled sample or paste your own text; add optional
   per-call `context`; click **Measure input usage** to see tokens vs. quota.
5. **Run** — **Summarize (batch)**, **Summarize (streaming)**, or **Abort** a
   running request. **Comparison mode** runs the same input across a
   `type × length` grid.
6. **Output** — rendered markdown or plain text, with a raw-text toggle, copy
   button, and latency readout.
7. **Event log** — a timestamped trace of every API call, state change,
   download progress, and normalized error.

---

## Project structure

```
SummarizerAPIDemo/
├─ index.html                 # the single-page Playground UI
├─ src/
│  ├─ app.js                  # UI wiring + rendering (no API details leak in)
│  ├─ summarizer-client.js    # documented wrapper over the Summarizer API
│  ├─ samples.js              # embedded sample texts (EN/ES/JA)
│  └─ styles.css              # single stylesheet (light + dark)
├─ package.json               # live-server dev dependency + npm scripts
├─ .nojekyll                  # serve files untouched on GitHub Pages
└─ .gitignore
```

Design notes:

- **No build step, no runtime dependencies.** Native ES modules loaded directly
  by the browser.
- **All paths are relative** (`./src/...`) so the app works under a GitHub Pages
  project subpath.
- **Samples are embedded** as a JS module rather than fetched, to avoid CORS /
  base-path issues on static hosting.
- The markdown renderer HTML-escapes input before formatting, so model output is
  displayed safely.

---

## Deploy to GitHub Pages

This is a fully static site, so GitHub Pages can serve it directly from the
repository — and GitHub Pages is served over **HTTPS**, which satisfies the
API's secure-context requirement.

1. Push to the `main` branch.
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source: Deploy from a branch**.
4. Choose **Branch: `main`**, **Folder: `/ (root)`**, then **Save**.
5. After it publishes, the app is available at
   `https://<user>.github.io/SummarizerAPIDemo/`.

The `.nojekyll` file ensures Pages serves every file as-is. Users still need a
supported Chrome build with Gemini Nano available to run the summarizer.

---

## References

- MDN — [Summarizer API](https://developer.mozilla.org/en-US/docs/Web/API/Summarizer_API)
- Chrome — [Summarize with built-in AI](https://developer.chrome.com/docs/ai/summarizer-api)
- Chrome — [Get started with built-in AI](https://developer.chrome.com/docs/ai/get-started)
- Demo — [Summarizer API Playground (official)](https://chrome.dev/web-ai-demos/summarization-api-playground/)

## License

MIT
