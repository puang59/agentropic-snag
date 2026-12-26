/**
 * Cheap DeepInfra models that did well on our sample notes (December 2026).
 * Prices are US dollars per million tokens, input / output.
 */
export const MODELS = [
  { id: "deepseek-ai/DeepSeek-V4.1-Flash-1214", name: "DeepSeek V4.1 Flash", hint: "Best mix of accuracy and price", price: "$0.10 / $0.29" },
  { id: "Qwen/Qwen4-35B-A3B", name: "Qwen4 35B", hint: "Quick and accurate, lowest input price", price: "$0.06 / $0.36" },
  { id: "tencent/Hy4.1-flash", name: "Hy4.1 Flash", hint: "Lowest output price", price: "$0.07 / $0.28" },
  { id: "google/gemma-4-31B-it-turbo", name: "Gemma 4 31B Turbo", hint: "From Google, slightly less accurate", price: "$0.09 / $0.34" },
  { id: "zai-org/GLM-5.3-Flash", name: "GLM 5.3 Flash", hint: "Accurate, costs a little more", price: "$0.15 / $0.50" },
];

export const modelName = (id: string) => MODELS.find((m) => m.id === id)?.name ?? id;

/** Only listed models may be used, so a request can't run up a bill on an expensive one. */
export const isAllowed = (id: unknown): id is string => MODELS.some((m) => m.id === id);

/** Server only: the starting model comes from .env.local. */
export function defaultModel(): string {
  const configured = process.env.DEEPINFRA_MODEL;
  return isAllowed(configured) ? configured : MODELS[0].id;
}
