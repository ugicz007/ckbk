import { getCloudflareContext } from "@opennextjs/cloudflare";

interface AIModelInput {
  prompt?: string;
  image?: number[];
  messages?: Array<{ role: string; content: string | Array<any> }>;
  [key: string]: any;
}

/**
 * Extracts the text content from an AI model response,
 * handling both Cloudflare Workers AI binding format (OpenAI-compatible)
 * and the HTTP API format.
 *
 * Binding (production) returns:  { choices: [{ message: { content: "..." } }], response: {...} }
 * HTTP API (local) returns:      { response: "...", ... }  (already unwrapped from result.result)
 */
export function extractAIText(aiOutput: any): string {
  if (!aiOutput) return "";

  // OpenAI-compatible format from Workers AI binding in production
  if (aiOutput.choices && Array.isArray(aiOutput.choices) && aiOutput.choices.length > 0) {
    const msg = aiOutput.choices[0]?.message?.content;
    if (typeof msg === "string") return msg;
  }

  // If binding already parsed JSON and put it in response (object)
  if (aiOutput.response && typeof aiOutput.response === "object") {
    return JSON.stringify(aiOutput.response);
  }

  // Plain string response from HTTP API
  if (typeof aiOutput.response === "string") return aiOutput.response;
  if (typeof aiOutput.text === "string") return aiOutput.text;
  if (typeof aiOutput === "string") return aiOutput;

  return JSON.stringify(aiOutput);
}

export async function runAIModel(model: string, input: AIModelInput): Promise<any> {
  // 1. Try to use Cloudflare context bindings (Edge environment)
  try {
    const context = getCloudflareContext();
    const env = context?.env as any;
    if (env && env.AI) {
      console.log(`Running model ${model} via Cloudflare Workers AI Binding`);
      try {
        return await env.AI.run(model, input);
      } catch (bindErr: any) {
        const isForbidden = bindErr.message?.includes("Forbidden") || bindErr.message?.includes("403") || bindErr.message?.includes("license") || bindErr.message?.includes("agree");
        if (isForbidden && model.includes("llama")) {
          console.log("Attempting to auto-agree to license terms via AI Binding...");
          try {
            await env.AI.run(model, { prompt: "agree" });
            return await env.AI.run(model, input);
          } catch (agreeErr) {
            console.error("Auto-agree via binding failed:", agreeErr);
          }
        }
        throw bindErr;
      }
    }
  } catch (e) {
    // getCloudflareContext throws in Node.js environment, fallback to API
    console.log("Cloudflare Workers AI binding not available. Falling back to HTTP API.");
  }

  // 2. Fallback to Cloudflare REST API (Local development)
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN || process.env.CLOUDFLARE_AI_TOKEN || process.env.NEXT_PUBLIC_CLOUDFLARE_API_TOKEN;

  if (!accountId || !apiToken) {
    console.error("Missing CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN or CLOUDFLARE_AI_TOKEN in environment variables.");
    throw new Error(
      "Cloudflare Workers AI is not configured. Provide CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN in .env.local for local development."
    );
  }

  const callApi = async (bodyInput: any) => {
    return await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyInput),
      }
    );
  };

  console.log(`Running model ${model} via Cloudflare HTTP API`);
  let response = await callApi(input);

  if (response.status === 403 && model.includes("llama")) {
    console.log("Got 403 Forbidden. Attempting to auto-agree to license terms via HTTP API...");
    try {
      const agreeRes = await callApi({ prompt: "agree" });
      if (agreeRes.ok) {
        console.log("Successfully agreed to Meta license. Retrying original request...");
        response = await callApi(input);
      } else {
        const agreeErrText = await agreeRes.text();
        console.error("Meta license agreement request failed:", agreeRes.status, agreeErrText);
      }
    } catch (agreeErr) {
      console.error("Error sending Meta license agreement:", agreeErr);
    }
  }

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`Cloudflare Workers AI API error: ${response.status} - ${errorText}`);
    throw new Error(`Cloudflare AI API request failed: ${response.statusText}`);
  }

  const result = await response.json();
  // Return full result object (not just result.result) to keep format uniform with binding
  return result.result ?? result;
}
