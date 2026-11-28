// Copyable client examples for an inference endpoint (spec 09 §11.2, doc 10
// §13). They read the API token from $HUB_TOKEN; a real token is never put in
// the page.

/** tokenEnvVar is the variable the examples read the API token from. */
export const tokenEnvVar = "HUB_TOKEN";

export interface ExampleOptions {
  /** The endpoint's OpenAI base URL from the hub, e.g. https://hub.example/ep/ep-x/v1. */
  baseUrl: string;
  /** The served model name (the endpoint's name). */
  model: string;
  /** CA file to trust when the hub uses a private CA (doc 11 §2.5), else undefined. */
  caFile?: string;
  prompt?: string;
}

const defaultPrompt = "Hello! What can you do?";

/** shQuote quotes s for a POSIX shell: single quotes, with ' written as '\''. */
export function shQuote(s: string): string {
  return `'${s.replaceAll("'", `'\\''`)}'`;
}

/** pyStr writes s as a Python string literal (JSON string syntax is valid Python). */
export function pyStr(s: string): string {
  return JSON.stringify(s);
}

function chatURL(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

/** curlExample is a non-streaming chat completion with curl. */
export function curlExample(o: ExampleOptions): string {
  const body = JSON.stringify({
    model: o.model,
    messages: [{ role: "user", content: o.prompt ?? defaultPrompt }],
  });
  const first = o.caFile ? `curl --cacert ${shQuote(o.caFile)} ${shQuote(chatURL(o.baseUrl))}` : `curl ${shQuote(chatURL(o.baseUrl))}`;
  return [
    `${first} \\`,
    `  -H "Authorization: Bearer $${tokenEnvVar}" \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d ${shQuote(body)}`,
  ].join("\n");
}

/** pythonExample streams a chat completion with the openai SDK. */
export function pythonExample(o: ExampleOptions): string {
  const lines = [
    "# pip install openai",
    "import os",
    "",
    o.caFile ? "from openai import DefaultHttpxClient, OpenAI" : "from openai import OpenAI",
    "",
    "client = OpenAI(",
    `    base_url=${pyStr(o.baseUrl)},`,
    `    api_key=os.environ[${pyStr(tokenEnvVar)}],`,
  ];
  if (o.caFile) {
    lines.push(`    http_client=DefaultHttpxClient(verify=${pyStr(o.caFile)}),`);
  }
  lines.push(
    ")",
    "",
    "stream = client.chat.completions.create(",
    `    model=${pyStr(o.model)},`,
    `    messages=[{"role": "user", "content": ${pyStr(o.prompt ?? defaultPrompt)}}],`,
    "    stream=True,",
    ")",
    "for chunk in stream:",
    "    if chunk.choices and chunk.choices[0].delta.content:",
    '        print(chunk.choices[0].delta.content, end="", flush=True)',
    "print()",
  );
  return lines.join("\n");
}
