const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  console.error("OPENAI_API_KEY is missing!");
}

async function openAiRequest(path: string, init: RequestInit) {
  const response = await fetch(`https://api.openai.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey || ""}`,
      ...init.headers,
    },
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`OpenAI request failed (${response.status}): ${details}`);
  }

  return response;
}

const SYSTEM_INSTRUCTION =
  "You are TELEPOT, an accurate and helpful AI assistant created by Prince Amoah and Emmanuel Opoku.";

export const sendMessage = async (
  history: { role: string; parts: { text: string }[] }[],
  message: string,
  isThinkingMode: boolean
) => {
  const messages = [
    { role: "system", content: SYSTEM_INSTRUCTION },
    ...history.map((item) => ({
      role: item.role === "model" ? "assistant" : "user",
      content: item.parts.map((part) => part.text).join("\n"),
    })),
    { role: "user", content: message },
  ];

  const response = await openAiRequest("/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: isThinkingMode ? "gpt-4.1" : "gpt-4o-mini",
      messages,
    }),
  });
  const data = await response.json();

  return {
    text: data.choices?.[0]?.message?.content || "",
    groundingMetadata: undefined,
  };
};

export const generateSpeech = async (
  text: string,
  voice: "alloy" | "echo" = "alloy"
): Promise<string | undefined> => {
  const response = await openAiRequest("/audio/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice,
      input: text,
      response_format: "mp3",
    }),
  });

  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

export const transcribeAudio = async (audioBlob: Blob): Promise<string> => {
  const form = new FormData();
  form.append("model", "whisper-1");
  form.append("file", audioBlob, "recording.webm");

  const response = await openAiRequest("/audio/transcriptions", {
    method: "POST",
    body: form,
  });
  const data = await response.json();
  return data.text || "";
};
