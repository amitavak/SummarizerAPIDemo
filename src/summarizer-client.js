/**
 * summarizer-client.js
 * -------------------------------------------------------------------------
 * A thin, well-documented wrapper around the browser **Summarizer API**
 * (Chrome built-in AI, powered by Gemini Nano).
 *
 * The wrapper does not hide anything — it simply centralizes feature
 * detection, availability checks, session creation (with download-progress
 * monitoring), batch/streaming summarization, input-usage measurement,
 * cancellation and error normalization so the UI layer stays small.
 *
 * Spec / docs:
 *   - https://developer.mozilla.org/en-US/docs/Web/API/Summarizer_API
 *   - https://developer.chrome.com/docs/ai/summarizer-api
 *
 * The real global is `self.Summarizer`. It is ONLY available in a secure
 * context (https or http://localhost) on a supported Chrome build with the
 * on-device model downloaded.
 * -------------------------------------------------------------------------
 */

/** Values that `Summarizer.availability()` can resolve to. */
export const AVAILABILITY = Object.freeze({
  UNAVAILABLE: 'unavailable',
  DOWNLOADABLE: 'downloadable',
  DOWNLOADING: 'downloading',
  AVAILABLE: 'available',
});

/**
 * Feature-detect the Summarizer API.
 * @returns {boolean} true if the `Summarizer` global exists.
 */
export function isSupported() {
  return typeof self !== 'undefined' && 'Summarizer' in self;
}

/**
 * Ask the browser whether the API can be used for the given core options.
 * The result depends on hardware, disk space and the requested language
 * combination, so pass the same core options you intend to use in create().
 *
 * @param {object} [coreOptions] type/format/length + language expectations.
 * @returns {Promise<'unavailable'|'downloadable'|'downloading'|'available'>}
 */
export async function availability(coreOptions = {}) {
  if (!isSupported()) return AVAILABILITY.UNAVAILABLE;
  return await self.Summarizer.availability(coreOptions);
}

/**
 * Create a summarizer session.
 *
 * @param {object} options              Full create() options (type, format,
 *                                       length, preference, sharedContext,
 *                                       expectedInputLanguages, outputLanguage,
 *                                       expectedContextLanguages).
 * @param {object} [hooks]
 * @param {(fraction:number)=>void} [hooks.onDownloadProgress] Called with a
 *        0..1 fraction while the model downloads.
 * @param {AbortSignal} [hooks.signal]  Abort creation / model download.
 * @returns {Promise<Summarizer>} A live summarizer session.
 */
export async function createSession(options = {}, hooks = {}) {
  if (!isSupported()) {
    throw new DOMException('Summarizer API is not supported here.', 'NotSupportedError');
  }
  const { onDownloadProgress, signal } = hooks;
  const createOptions = { ...options };

  if (typeof onDownloadProgress === 'function') {
    createOptions.monitor = (m) => {
      m.addEventListener('downloadprogress', (event) => {
        // `event.loaded` is a 0..1 fraction of the download completed.
        onDownloadProgress(event.loaded);
      });
    };
  }
  if (signal) createOptions.signal = signal;

  return await self.Summarizer.create(createOptions);
}

/**
 * Batch summarization: the whole input is processed, then the full summary
 * string is returned.
 *
 * @param {Summarizer} session
 * @param {string} input
 * @param {object} [opts]
 * @param {string} [opts.context] Per-call background context.
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<string>}
 */
export async function summarizeBatch(session, input, opts = {}) {
  const { context, signal } = opts;
  return await session.summarize(input, { context, signal });
}

/**
 * Streaming summarization: yields incremental chunks as they are produced.
 * Concatenate the chunks to build the full summary.
 *
 * @param {Summarizer} session
 * @param {string} input
 * @param {object} [opts]
 * @param {string} [opts.context]
 * @param {AbortSignal} [opts.signal]
 * @returns {AsyncGenerator<string>}
 */
export async function* summarizeStream(session, input, opts = {}) {
  const { context, signal } = opts;
  const stream = session.summarizeStreaming(input, { context, signal });
  for await (const chunk of stream) {
    yield chunk;
  }
}

/**
 * Estimate how many input tokens the given text (plus optional context) will
 * consume. Compare against `getInputQuota()` to predict quota errors.
 *
 * @param {Summarizer} session
 * @param {string} input
 * @param {object} [opts]
 * @param {string} [opts.context]
 * @returns {Promise<number|null>} token count, or null if unsupported.
 */
export async function measureInputUsage(session, input, opts = {}) {
  if (!session || typeof session.measureInputUsage !== 'function') return null;
  const { context } = opts;
  return await session.measureInputUsage(input, { context });
}

/**
 * The maximum number of input tokens the session accepts.
 * @param {Summarizer} session
 * @returns {number|null}
 */
export function getInputQuota(session) {
  return session && typeof session.inputQuota === 'number' ? session.inputQuota : null;
}

/**
 * Release the on-device resources held by a session. The session cannot be
 * used afterwards.
 * @param {Summarizer} session
 */
export function destroySession(session) {
  if (session && typeof session.destroy === 'function') {
    session.destroy();
  }
}

/**
 * Read back the effective configuration of a live session (the browser may
 * apply defaults). Useful for the diagnostics panel.
 * @param {Summarizer} session
 * @returns {object}
 */
export function describeSession(session) {
  if (!session) return {};
  return {
    type: session.type,
    format: session.format,
    length: session.length,
    sharedContext: session.sharedContext,
    expectedInputLanguages: session.expectedInputLanguages,
    expectedContextLanguages: session.expectedContextLanguages,
    outputLanguage: session.outputLanguage,
    inputQuota: session.inputQuota,
  };
}

/**
 * Turn a thrown value (usually a DOMException) into a friendly, actionable
 * message. The Summarizer API surfaces failures via standard DOMException
 * names, so we map the ones developers actually hit.
 *
 * @param {unknown} err
 * @returns {{ name: string, message: string }}
 */
export function normalizeError(err) {
  if (!err) return { name: 'UnknownError', message: 'An unknown error occurred.' };

  const name = err.name || 'Error';
  const friendly = {
    NotSupportedError:
      'Unsupported configuration or language combination for this browser/model.',
    NotAllowedError:
      'Not allowed. The API may be blocked by Permissions Policy, or a user gesture is required before creating a session.',
    NotReadableError:
      'The on-device model could not be downloaded or read. Check free disk space (~22 GB) and your network connection.',
    QuotaExceededError:
      'The input exceeds the model input quota. Try shorter text or split it up.',
    AbortError: 'The operation was aborted.',
    InvalidStateError:
      'Invalid state. The session may have been destroyed, or the document is not active.',
    SecurityError:
      'Blocked by the browser security model. The API needs a secure context (https or http://localhost).',
  };

  let message = friendly[name] || err.message || String(err);

  // QuotaExceededError carries `requested` / `quota` token counts in the spec.
  if (name === 'QuotaExceededError') {
    const requested = typeof err.requested === 'number' ? err.requested : null;
    const quota = typeof err.quota === 'number' ? err.quota : null;
    if (requested !== null && quota !== null) {
      message += ` (requested ${requested}, quota ${quota} tokens)`;
    }
  }

  return { name, message };
}
