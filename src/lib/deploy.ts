// Deploy form logic (spec 09 §5.1, §11.2): parsing the text fields and the
// checks from api.CreateInferenceRequest.Validate that are simple to mirror.
// The hub validates everything again; this only gives early feedback.
import {
  MaxEnvEntries,
  MaxEnvValueLen,
  MaxExtraArgLen,
  MaxExtraArgs,
  MaxGPUs,
  MaxModelLen,
  MaxReplicas,
  MinReplicas,
  RuntimeLlamaCPP,
  type CreateInferenceRequest,
  type Runtime,
} from "../api/types.ts";
import { nameError } from "./names.ts";

/** DeployValues are the form's raw inputs, all strings. */
export interface DeployValues {
  clusterId: string;
  name: string;
  runtime: string;
  model: string;
  gpus: string;
  replicas: string;
  cpu: string;
  memory: string;
  /** One argument per line. */
  extraArgs: string;
  /** One KEY=value per line. */
  env: string;
}

export type DeployField = keyof DeployValues;

/** FieldErrors maps form fields to a message; `form` is for errors that fit no field. */
export type FieldErrors = Partial<Record<DeployField | "form", string>>;

export const emptyDeployValues: DeployValues = {
  clusterId: "",
  name: "",
  runtime: "",
  model: "",
  gpus: "",
  replicas: "1",
  cpu: "",
  memory: "",
  extraArgs: "",
  env: "",
};

const envKeyRe = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** parseExtraArgs splits the textarea into arguments: one per line, trimmed, blank lines skipped. */
export function parseExtraArgs(text: string): string[] {
  return text
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "");
}

/** extraArgsError checks the parsed arguments against the hub's limits. */
export function extraArgsError(args: string[]): string | undefined {
  if (args.length > MaxExtraArgs) {
    return `At most ${MaxExtraArgs} arguments allowed, got ${args.length}`;
  }
  const long = args.findIndex((a) => a.length > MaxExtraArgLen);
  if (long >= 0) {
    return `Argument ${long + 1} is longer than ${MaxExtraArgLen} characters`;
  }
  return undefined;
}

export interface ParsedEnv {
  env: Record<string, string>;
  errors: string[];
}

/**
 * parseEnv reads `KEY=value` lines. Blank lines and lines starting with `#`
 * are skipped. The key is trimmed; the value is everything after the first
 * `=`, kept as typed (it may contain `=` or spaces). Errors name the line.
 */
export function parseEnv(text: string): ParsedEnv {
  const env: Record<string, string> = {};
  const errors: string[] = [];
  const lines = text.split(/\r\n|\r|\n/);
  lines.forEach((raw, i) => {
    const n = i + 1;
    if (raw.trim() === "" || raw.trimStart().startsWith("#")) {
      return;
    }
    const eq = raw.indexOf("=");
    if (eq < 0) {
      errors.push(`Line ${n}: expected KEY=value`);
      return;
    }
    const key = raw.slice(0, eq).trim();
    const value = raw.slice(eq + 1);
    if (!envKeyRe.test(key)) {
      errors.push(
        key === ""
          ? `Line ${n}: the variable name is missing`
          : `Line ${n}: invalid variable name "${key}": use letters, digits and '_', not starting with a digit`,
      );
      return;
    }
    if (Object.hasOwn(env, key)) {
      errors.push(`Line ${n}: ${key} is set twice`);
      return;
    }
    if (value.length > MaxEnvValueLen) {
      errors.push(`Line ${n}: the value of ${key} is longer than ${MaxEnvValueLen} characters`);
      return;
    }
    env[key] = value;
  });
  const count = Object.keys(env).length;
  if (count > MaxEnvEntries) {
    errors.push(`At most ${MaxEnvEntries} variables allowed, got ${count}`);
  }
  return { env, errors };
}

// Kubernetes quantity syntax (k8s.io/apimachinery resource.ParseQuantity):
// a signed decimal number with an optional binary (Ki..Ei), decimal
// (n, u, m, k, M..E) or exponent (e3, E-2) suffix.
const quantityRe = /^[+-]?(\d+(\.\d*)?|\.\d+)([KMGTPE]i|[numkMGTPE]|[eE][+-]?\d+)?$/;

/** isQuantity reports whether s looks like a Kubernetes quantity such as 500m, 4 or 16Gi. */
export function isQuantity(s: string): boolean {
  return quantityRe.test(s);
}

/** splitLlamaCPPModel mirrors api.SplitLlamaCPPModel: "<owner>/<repo>:<file.gguf>". */
export function splitLlamaCPPModel(model: string): { repo: string; file: string } | undefined {
  const i = model.lastIndexOf(":");
  if (i < 0) {
    return undefined;
  }
  const repo = model.slice(0, i);
  const file = model.slice(i + 1);
  const slash = repo.indexOf("/");
  if (slash < 0) {
    return undefined;
  }
  const owner = repo.slice(0, slash);
  const name = repo.slice(slash + 1);
  if (owner === "" || name === "" || name.includes("/")) {
    return undefined;
  }
  if (file.length <= ".gguf".length || !file.toLowerCase().endsWith(".gguf") || file.includes("/")) {
    return undefined;
  }
  return { repo, file };
}

/** modelError mirrors the model checks in api.CreateInferenceRequest.Validate. */
export function modelError(runtime: string, model: string): string | undefined {
  if (model === "") {
    return "Model is required";
  }
  if (model.length > MaxModelLen) {
    return `Model must be at most ${MaxModelLen} characters`;
  }
  if (/\s/.test(model)) {
    return "Model must not contain spaces";
  }
  if (model.startsWith("-")) {
    return "Model must not start with '-'";
  }
  if (runtime === RuntimeLlamaCPP && !splitLlamaCPPModel(model)) {
    return "llama.cpp needs <owner>/<repo>:<file.gguf>, e.g. Qwen/Qwen2.5-0.5B-Instruct-GGUF:qwen2.5-0.5b-instruct-q4_k_m.gguf";
  }
  return undefined;
}

// parseCount reads an optional whole number. "" is undefined (use the default).
function parseCount(s: string): number | undefined | "invalid" {
  const t = s.trim();
  if (t === "") {
    return undefined;
  }
  return /^\d+$/.test(t) ? Number(t) : "invalid";
}

export interface DeployResult {
  /** Set when there are no errors. */
  request?: CreateInferenceRequest;
  errors: FieldErrors;
}

/**
 * validateDeploy checks the form and builds the request. Blank GPUs and
 * replicas are left out, so the hub applies the runtime's default and 1.
 */
export function validateDeploy(v: DeployValues, runtimes: readonly Runtime[]): DeployResult {
  const errors: FieldErrors = {};

  if (v.clusterId === "") {
    errors.clusterId = "Choose a cluster";
  }
  const nameErr = nameError(v.name);
  if (nameErr) {
    errors.name = nameErr;
  }

  const rt = runtimes.find((r) => r.id === v.runtime);
  if (!rt) {
    errors.runtime = v.runtime === "" ? "Choose a runtime" : `Unknown runtime "${v.runtime}"`;
  }

  const model = v.model.trim();
  const modelErr = modelError(v.runtime, model);
  if (modelErr) {
    errors.model = modelErr;
  }

  const gpus = parseCount(v.gpus);
  if (gpus === "invalid" || (gpus !== undefined && gpus > MaxGPUs)) {
    errors.gpus = `GPUs must be a whole number between 0 and ${MaxGPUs}`;
  } else if (rt?.requiresGpu && (gpus ?? rt.defaultGpus) < 1) {
    errors.gpus = `${rt.displayName || rt.id} needs at least 1 GPU`;
  }

  const replicas = parseCount(v.replicas);
  if (replicas === "invalid" || (replicas !== undefined && (replicas < MinReplicas || replicas > MaxReplicas))) {
    errors.replicas = `Replicas must be between ${MinReplicas} and ${MaxReplicas}`;
  }

  const cpu = v.cpu.trim();
  if (cpu !== "" && !isQuantity(cpu)) {
    errors.cpu = `"${cpu}" is not a valid quantity (examples: 500m, 2, 4)`;
  }
  const memory = v.memory.trim();
  if (memory !== "" && !isQuantity(memory)) {
    errors.memory = `"${memory}" is not a valid quantity (examples: 512Mi, 2Gi, 16Gi)`;
  }

  const extraArgs = parseExtraArgs(v.extraArgs);
  const argsErr = extraArgsError(extraArgs);
  if (argsErr) {
    errors.extraArgs = argsErr;
  }

  const env = parseEnv(v.env);
  if (env.errors.length > 0) {
    errors.env = env.errors.join("; ");
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  const request: CreateInferenceRequest = { clusterId: v.clusterId, name: v.name, runtime: v.runtime, model };
  if (typeof gpus === "number") {
    request.gpus = gpus;
  }
  if (typeof replicas === "number") {
    request.replicas = replicas;
  }
  if (cpu !== "") {
    request.cpu = cpu;
  }
  if (memory !== "") {
    request.memory = memory;
  }
  if (extraArgs.length > 0) {
    request.extraArgs = extraArgs;
  }
  if (Object.keys(env.env).length > 0) {
    request.env = env.env;
  }
  return { request, errors: {} };
}

const fieldRe = /^([A-Za-z][A-Za-z0-9_]*)(\[\d+\]|\.[A-Za-z_][A-Za-z0-9_]*)?: /;

const formFields: ReadonlySet<string> = new Set<DeployField>([
  "clusterId",
  "name",
  "runtime",
  "model",
  "gpus",
  "replicas",
  "cpu",
  "memory",
  "extraArgs",
  "env",
]);

/**
 * hubFieldErrors splits the hub's validation message ("field: message;
 * field: message", spec 09 §5.1) into per-field errors. `extraArgs[3]` and
 * `env.KEY` go to their field; text that names no known field goes to `form`.
 * A "; " inside a message (for example in a quoted env name) stays in that
 * message, because only "; <field>: " starts a new one.
 */
export function hubFieldErrors(message: string): FieldErrors {
  const parts: string[] = [];
  for (const piece of message.split("; ")) {
    if (parts.length === 0 || fieldRe.test(piece)) {
      parts.push(piece);
    } else {
      parts[parts.length - 1] += "; " + piece;
    }
  }
  const errors: FieldErrors = {};
  const add = (field: DeployField | "form", text: string) => {
    errors[field] = errors[field] ? `${errors[field]}; ${text}` : text;
  };
  for (const part of parts) {
    const m = fieldRe.exec(part);
    if (m && formFields.has(m[1])) {
      const sub = m[2] ?? "";
      const text = part.slice(m[0].length);
      add(m[1] as DeployField, sub.startsWith("[") ? `item ${Number(sub.slice(1, -1)) + 1} ${text}` : sub.startsWith(".") ? `${sub.slice(1)}: ${text}` : text);
    } else {
      add("form", part);
    }
  }
  return errors;
}
