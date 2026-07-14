/**
 * samples.js
 * -------------------------------------------------------------------------
 * Sample input texts embedded as a module (instead of fetched .txt files) so
 * the Playground works reliably on GitHub Pages project subpaths and without
 * any CORS / base-path concerns.
 *
 * Every text below is original content written for this demo.
 * Each sample carries a suggested `context` and its language code so the UI
 * can pre-select the matching "expected input language".
 * -------------------------------------------------------------------------
 */

export const SAMPLES = [
  {
    id: 'article',
    label: 'Tech article (EN)',
    lang: 'en',
    context: 'A technology article written for a general audience.',
    text: `On-device artificial intelligence is reshaping how modern web applications are built. For years, running a capable language model meant sending user data to a remote server, waiting for a response, and paying for every request. That approach worked, but it introduced latency, recurring costs, and real privacy concerns. A new generation of browsers is changing the equation by shipping compact foundation models that run directly on the user's own machine.

The advantages are immediate. Because inference happens locally, text never leaves the device, which is a meaningful win for privacy-sensitive tasks such as summarizing personal notes or health information. Local execution also removes network round-trips, so results can begin streaming back almost instantly. And because there is no per-call billing, developers can build features that would be prohibitively expensive with a hosted API.

There are trade-offs, of course. On-device models are smaller than their cloud counterparts, so they excel at focused tasks like summarization, rewriting, and translation rather than open-ended reasoning. They also require capable hardware and a one-time model download that can be several gigabytes. Browsers mitigate this by sharing a single model across every site the user visits, so the download cost is paid once rather than once per application.

For product teams, the practical guidance is to treat on-device AI as a progressive enhancement. Detect whether the capability exists, fall back gracefully when it does not, and always tell users what is happening during the initial download. Features that are genuinely useful offline, latency-sensitive, or privacy-critical are the strongest candidates. Used well, built-in models let the web feel faster and more private while lowering the cost of shipping intelligent features.`,
  },

  {
    id: 'chat',
    label: 'Support chat transcript (EN)',
    lang: 'en',
    context: 'A customer support chat transcript between a customer and an agent.',
    text: `Customer: Hi, my order #4821 was supposed to arrive yesterday but it still hasn't shown up.
Agent: I'm sorry about the delay. Let me pull up your order right now.
Customer: Thanks. I paid extra for next-day shipping, so I'm a bit frustrated.
Agent: That's completely understandable. I can see the carrier marked it as delayed due to severe weather in your region.
Customer: Okay, but is it actually going to arrive today?
Agent: The latest estimate shows delivery by 8 PM tonight. I've also refunded your next-day shipping fee since we didn't meet that promise.
Customer: I really appreciate that. Can you send me a tracking link?
Agent: Absolutely. I've just emailed it to the address on file, and you'll get a text message when the driver is nearby.
Customer: Great, that works for me. Thanks for sorting it out so quickly.
Agent: My pleasure. Is there anything else I can help you with today?
Customer: No, that's everything.
Agent: Wonderful. Have a great day, and thank you for your patience.`,
  },

  {
    id: 'review',
    label: 'Book review (EN)',
    lang: 'en',
    context: 'A book review. Marketing-friendly summaries are welcome.',
    text: `I picked up "The Lantern of Quiet Hours" expecting a slow, meditative novel, and in some ways that is exactly what it is — but it surprised me. The story follows a retired cartographer who inherits a lighthouse and, with it, a battered box of unsent letters written by a stranger. What could have been a sleepy premise becomes quietly gripping as the letters begin to predict small events in his own life.

The author's prose is unhurried and precise, full of tiny observations that reward patient reading. The middle section drags a little; a subplot about the town council feels like padding and could have been trimmed. But the final hundred pages are extraordinary, tying every loose thread into an ending that feels both inevitable and completely unexpected.

Ultimately it is a book about memory, regret, and the maps we draw to make sense of our lives. I closed the last page and immediately wanted to start again from the beginning.`,
  },

  {
    id: 'spanish',
    label: 'Artículo de tecnología (ES)',
    lang: 'es',
    context: 'Un artículo de tecnología escrito para el público general.',
    text: `La inteligencia artificial que se ejecuta en el propio dispositivo está cambiando la forma en que se crean las aplicaciones web. Durante años, usar un modelo de lenguaje potente significaba enviar los datos del usuario a un servidor remoto, esperar la respuesta y pagar por cada petición. Ahora, los navegadores modernos incluyen modelos compactos que se ejecutan directamente en la máquina del usuario.

La ventaja es clara: el texto nunca sale del dispositivo, los resultados llegan sin demoras de red y no hay costes por cada llamada. A cambio, estos modelos son más pequeños y requieren hardware capaz y una descarga inicial que puede ocupar varios gigabytes.

La recomendación práctica es tratar esta función como una mejora progresiva: detectar si existe, ofrecer una alternativa cuando no está disponible e informar al usuario mientras se descarga el modelo.`,
  },

  {
    id: 'japanese',
    label: '技術記事 (JA)',
    lang: 'ja',
    context: '一般の読者向けに書かれた技術記事。',
    text: `端末の上で動く人工知能は、ウェブアプリケーションの作り方を変えつつあります。これまで高性能な言語モデルを使うには、利用者のデータを遠くのサーバーに送り、応答を待ち、呼び出しごとに費用を払う必要がありました。最新のブラウザーは、利用者の端末で直接動く小さなモデルを搭載し始めています。

利点は明確です。文章が端末の外に出ないため個人情報を守りやすく、ネットワークの遅延がなく、呼び出しごとの課金もありません。一方で、こうしたモデルは小型であり、対応した機器と、数ギガバイトになることもある初回のダウンロードが必要です。

実用的な助言は、この機能を段階的な強化として扱うことです。まず利用できるかを検出し、使えない場合の代替を用意し、ダウンロード中は利用者に状況を伝えましょう。`,
  },
];

/** Look up a sample by its id. */
export function getSample(id) {
  return SAMPLES.find((s) => s.id === id) || null;
}
