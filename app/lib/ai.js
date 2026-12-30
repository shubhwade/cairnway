/**
 * One small client for the optional AI providers. Every feature that calls it
 * also has a rule-based path, so the app works with no key at all.
 * Order: Gemini, OpenAI, Hugging Face; the first one with a key that answers wins.
 */
const TIMEOUT_MS = 25000;

class AiUnavailable extends Error {}

async function postJson(url, headers, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function gemini({ system, user, json, image }) {
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const parts = [{ text: user }];
  if (image) parts.push({ inlineData: { mimeType: image.mimeType, data: image.base64 } });
  const data = await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { "x-goog-api-key": process.env.GEMINI_API_KEY },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts }],
      ...(json ? { generationConfig: { responseMimeType: "application/json" } } : {}),
    },
  );
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
}

function openAiStyle(url, keyName, modelName, fallbackModel) {
  return async ({ system, user, json, image }) => {
    const content = image
      ? [
          { type: "text", text: user },
          { type: "image_url", image_url: { url: `data:${image.mimeType};base64,${image.base64}` } },
        ]
      : user;
    const data = await postJson(
      url,
      { Authorization: `Bearer ${process.env[keyName]}` },
      {
        model: process.env[modelName] || fallbackModel,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
        ...(json ? { response_format: { type: "json_object" } } : {}),
      },
    );
    return data.choices?.[0]?.message?.content || "";
  };
}

const PROVIDERS = [
  { name: "Gemini", key: "GEMINI_API_KEY", call: gemini },
  {
    name: "OpenAI",
    key: "OPENAI_API_KEY",
    call: openAiStyle("https://api.openai.com/v1/chat/completions", "OPENAI_API_KEY", "OPENAI_MODEL", "gpt-6-luna"),
  },
  {
    name: "Hugging Face",
    key: "HUGGINGFACE_API_KEY",
    call: openAiStyle(
      "https://router.huggingface.co/v1/chat/completions",
      "HUGGINGFACE_API_KEY",
      "HUGGINGFACE_MODEL",
      "meta-llama/Llama-3.3-70B-Instruct",
    ),
  },
];

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = String(text || "").match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function aiConfigured() {
  return PROVIDERS.some((p) => process.env[p.key]);
}

/** Returns { provider, text, data }. With json: true, data is the parsed object. */
async function complete({ system, user, json = false, image = null }) {
  for (const provider of PROVIDERS) {
    if (!process.env[provider.key]) continue;
    try {
      const text = (await provider.call({ system, user, json, image })).trim();
      const data = json ? parseJson(text) : null;
      if (text && (!json || data)) return { provider: provider.name, text, data };
    } catch (err) {
      console.warn(`${provider.name} did not answer: ${err.message}`);
    }
  }
  throw new AiUnavailable("No AI provider answered");
}

module.exports = { complete, aiConfigured, parseJson, AiUnavailable };
