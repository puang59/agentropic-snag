import { z } from "zod";

const URL = "https://api.deepinfra.com/v1/openai/chat/completions";

/** A failure we can explain to the user in plain words. */
export class AiError extends Error {}

type Request<T extends z.ZodType> = { model: string; system: string; user: string; schema: T };

/**
 * Asks a DeepInfra model for JSON in the shape of `schema`.
 * The schema is used twice: the model is told to follow it, then Zod checks that it did.
 */
export async function askForJson<T extends z.ZodType>({ model, system, user, schema }: Request<T>) {
  const key = process.env.DEEPINFRA_API_KEY;
  if (!key) throw new AiError("DEEPINFRA_API_KEY is missing from .env.local.");

  const started = Date.now();
  let response: Response;
  let body;
  try {
    response = await fetch(URL, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 4000,
        reasoning_effort: "none", // short, factual extraction doesn't need slow "thinking"
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        response_format: {
          type: "json_schema",
          json_schema: { name: "result", strict: true, schema: z.toJSONSchema(schema) },
        },
      }),
    });
    body = await response.json().catch(() => null);
  } catch {
    throw new AiError("The AI didn't respond. Check your connection and try again.");
  }

  if (response.status === 401) throw new AiError("DeepInfra rejected the API key.");
  if (response.status === 429) throw new AiError("DeepInfra is busy. Wait a moment or switch model.");
  if (!response.ok) throw new AiError(`DeepInfra returned an error (${response.status}). Try another model.`);

  const parsed = schema.safeParse(parseJson(body?.choices?.[0]?.message?.content));
  if (!parsed.success) throw new AiError("The AI's answer was badly formed, so it was discarded. Try again or switch model.");

  return {
    data: parsed.data,
    ms: Date.now() - started,
    cost: Number(body.usage?.estimated_cost ?? 0), // US dollars
  };
}

function parseJson(text: unknown): unknown {
  if (typeof text !== "string") return null;
  try {
    return JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, "")); // some models add a code fence
  } catch {
    return null;
  }
}
