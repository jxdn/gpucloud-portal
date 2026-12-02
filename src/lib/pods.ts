// GPU pods (spec 13): the pure helpers behind the Offers, Create, My pods and
// Pod detail pages. Unit tested; no React here.
import { shQuote } from "./examples.ts";
import { isValidName, nameError } from "./names.ts";
import { reservedPortError } from "./podSSH.ts";
import {
  GPUModelA40,
  GPUModelB200,
  GPUModelH100,
  GPUModelH200,
  GPUModelRTX6000Ada,
  GPUModelRTXA6000,
  GPUModelRTXPRO6000,
  MaxImageRefLen,
  MaxPodArgLen,
  MaxPodArgs,
  MaxPodDiskGiB,
  MaxPodEnv,
  MaxPodGPUs,
  MaxPodPorts,
  MinPodDiskGiB,
  PathKeep,
  OfferSortCUDA,
  OfferSortFree,
  OfferSortVRAM,
  PodDeleting,
  PodFailed,
  PodPending,
  PodPulling,
  PodRunning,
  PodStopped,
  PodStopping,
  type CreatePodRequest,
  type CUDAVersion,
  type GPUModel,
  type GPUOffer,
  KubernetesEventsUnavailable,
  PodEventSourceKubernetes,
  type PodEventList,
  type PodPhase,
  type PodPort,
  type PodTemplate,
} from "../api/types.ts";

/** offerModels are the model chips on the Offers page, in the hub's order (spec 13 §1.2). */
export const offerModels: GPUModel[] = [
  GPUModelA40,
  GPUModelH100,
  GPUModelH200,
  GPUModelB200,
  GPUModelRTXA6000,
  GPUModelRTX6000Ada,
  GPUModelRTXPRO6000,
];

/** gpuCountChoices are the GPU count filter's options. */
export const gpuCountChoices = [1, 2, 4, 8];

/** cudaChoices are the min CUDA filter's options ("" is any). */
export const cudaChoices = ["12.4", "12.6", "12.8", "13.0"];

export type OfferSort = typeof OfferSortFree | typeof OfferSortVRAM | typeof OfferSortCUDA;

export const offerSorts: { value: OfferSort; label: string }[] = [
  { value: OfferSortFree, label: "Most free GPUs" },
  { value: OfferSortVRAM, label: "Most GPU memory" },
  { value: OfferSortCUDA, label: "Newest CUDA" },
];

/** offerRefetchMs: the Offers page polls every 10 s; pod lists every 5 s. */
export const offerRefetchMs = 10_000;
export const podListRefetchMs = 5_000;
export const podEventsRefetchMs = 10_000;

/** podRefetchMs: a pod's detail polls every 2 s while its phase changes, every 10 s when it is settled. */
export function podRefetchMs(phase: PodPhase | undefined): number {
  return phase === PodRunning || phase === PodStopped || phase === PodFailed ? 10_000 : 2_000;
}

/**
 * OfferQuery is the Offers filter. The page URL uses the same parameter names
 * and units as GET /api/v1/pods/offers, so the two never drift: vramMin is
 * MiB (the page shows GiB), diskMin GiB, cudaMin "12.4".
 */
export interface OfferQuery {
  model?: GPUModel;
  gpus?: number;
  vramMin?: number;
  cudaMin?: string;
  diskMin?: number;
  cluster?: string;
  sort?: OfferSort;
}

const offerKeys = ["model", "gpus", "vramMin", "cudaMin", "diskMin", "cluster", "sort"] as const;

function positiveInt(s: string | null, max: number): number | undefined {
  if (s === null || !/^\d+$/.test(s)) {
    return undefined;
  }
  const n = Number(s);
  return n >= 1 && n <= max ? n : undefined;
}

/** parseCUDA reads "12.4" into {major, minor}; anything else is undefined. */
export function parseCUDA(s: string | null | undefined): CUDAVersion | undefined {
  const m = /^(\d{1,3})\.(\d{1,3})$/.exec(s ?? "");
  return m ? { major: Number(m[1]), minor: Number(m[2]) } : undefined;
}

/** cudaAtLeast compares as (major, minor) integers, so 12.10 ≥ 12.4 (spec 13 §5.3). */
export function cudaAtLeast(have: CUDAVersion, want: CUDAVersion): boolean {
  return have.major !== want.major ? have.major > want.major : have.minor >= want.minor;
}

/** formatCUDA writes {12, 8} as "12.8". */
export function formatCUDA(v: CUDAVersion): string {
  return `${v.major}.${v.minor}`;
}

/** parseOfferQuery reads the Offers filter from a URL. Unknown or malformed values are dropped. */
export function parseOfferQuery(p: URLSearchParams): OfferQuery {
  const q: OfferQuery = {};
  const model = p.get("model");
  if (model && offerModels.includes(model)) {
    q.model = model;
  }
  q.gpus = positiveInt(p.get("gpus"), MaxPodGPUs);
  q.vramMin = positiveInt(p.get("vramMin"), 1 << 24);
  const cuda = parseCUDA(p.get("cudaMin"));
  if (cuda) {
    q.cudaMin = formatCUDA(cuda);
  }
  q.diskMin = positiveInt(p.get("diskMin"), MaxPodDiskGiB);
  const cluster = p.get("cluster");
  if (cluster && cluster.length <= 64) {
    q.cluster = cluster;
  }
  const sort = p.get("sort");
  if (offerSorts.some((s) => s.value === sort)) {
    q.sort = sort as OfferSort;
  }
  for (const k of offerKeys) {
    if (q[k] === undefined) {
      delete q[k];
    }
  }
  return q;
}

/** offerQueryToParams writes the filter back, in a fixed order, leaving out what is unset. */
export function offerQueryToParams(q: OfferQuery): URLSearchParams {
  const p = new URLSearchParams();
  for (const k of offerKeys) {
    const v = q[k];
    if (v !== undefined && v !== "") {
      p.set(k, String(v));
    }
  }
  return p;
}

/** isFiltered reports whether any filter (not the sort) is set. */
export function isFiltered(q: OfferQuery): boolean {
  return offerKeys.some((k) => k !== "sort" && q[k] !== undefined);
}

/** gibToMiB and mibToGiB convert between the page's GiB and the API's MiB. */
export function gibToMiB(gib: number): number {
  return Math.round(gib * 1024);
}

export function mibToGiB(mib: number): number {
  return mib / 1024;
}

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

/** formatGiB writes MiB as GiB with at most one decimal: 81559 → "79.6 GiB". */
export function formatGiB(mib: number): string {
  return `${trimNumber(mibToGiB(mib))} GiB`;
}

/** formatBytes writes a byte count as GiB (or MiB below 1 GiB). */
export function formatBytes(bytes: number): string {
  const mib = bytes / (1 << 20);
  return mib >= 1024 ? formatGiB(mib) : `${trimNumber(mib)} MiB`;
}

/** formatVCPU writes millicores as vCPU: 16000 → "16 vCPU". */
export function formatVCPU(milli: number): string {
  return `${trimNumber(milli / 1000)} vCPU`;
}

/** offerTitle is "H100 · 80GB HBM3", or just the model without a variant. */
export function offerTitle(o: Pick<GPUOffer, "model" | "variant">): string {
  return o.variant ? `${o.model} · ${o.variant}` : o.model;
}

/** offerKey identifies an offer: the hub groups by cluster, product, memory and CUDA (spec 13 §5.3). */
export function offerKey(o: GPUOffer): string {
  return `${o.clusterId}/${o.gpuProduct}/${o.gpuMemoryMiB}/${o.cuda}`;
}

/** maxGpusChoice is the most GPUs the create form offers: maxGpusPerPod, or 8 when none is free (the pod waits). */
export function maxGpusChoice(o: Pick<GPUOffer, "maxGpusPerPod">): number {
  return o.maxGpusPerPod > 0 ? Math.min(o.maxGpusPerPod, MaxPodGPUs) : MaxPodGPUs;
}

/**
 * templateDisabledReason says why a template can't run on an offer: its CUDA
 * is below the template's minimum, or its GPU memory below minVramMiB.
 */
export function templateDisabledReason(
  t: Pick<PodTemplate, "minCuda" | "minVramMiB">,
  o: Pick<GPUOffer, "cuda" | "cudaMajor" | "cudaMinor" | "gpuMemoryMiB">,
): string | undefined {
  if (!cudaAtLeast({ major: o.cudaMajor, minor: o.cudaMinor }, t.minCuda)) {
    return `needs CUDA ${formatCUDA(t.minCuda)}; this offer has ${o.cuda}`;
  }
  if (t.minVramMiB && o.gpuMemoryMiB < t.minVramMiB) {
    return `needs ${formatGiB(t.minVramMiB)} of GPU memory; this offer has ${formatGiB(o.gpuMemoryMiB)}`;
  }
  return undefined;
}

const nameAlphabet = "abcdefghijklmnopqrstuvwxyz0123456789";

/** defaultPodName is "<template>-<4 random>", a valid name (spec 13 §6). */
export function defaultPodName(template: string, random: () => number = Math.random): string {
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += nameAlphabet[Math.floor(random() * nameAlphabet.length) % nameAlphabet.length];
  }
  const base = template.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 27).replace(/^-+|-+$/g, "");
  const name = base ? `${base}-${suffix}` : `pod-${suffix}`;
  return isValidName(name) ? name : `pod-${suffix}`;
}

const envKeyRe = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** envKeyError checks an env name as api validatePodEnv does. */
export function envKeyError(key: string): string | undefined {
  if (key === "") {
    return "Name is required";
  }
  if (!envKeyRe.test(key)) {
    return "Use letters, digits and _, not starting with a digit";
  }
  if (key.toUpperCase().startsWith("NVIDIA_")) {
    return "Names starting with NVIDIA_ are reserved (the cluster sets which GPUs a pod sees)";
  }
  return undefined;
}

const portNameRe = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

/** portNameError checks a port name as api.ValidPortName does: a DNS label ≤ 15 with a letter, no "--". */
export function portNameError(name: string): string | undefined {
  if (name === "") {
    return undefined;
  }
  if (name.length > 15 || !portNameRe.test(name) || !/[a-z]/.test(name) || name.includes("--")) {
    return "Lowercase letters, digits and '-', at most 15 characters, with a letter";
  }
  return undefined;
}

/** splitLines turns a textarea into items, one per non-empty line (command, args, egress CIDRs). */
export function splitLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");
}

// Characters that need no quoting in a POSIX shell word.
const safeWord = /^[A-Za-z0-9_@%+=:,./-]+$/;

function word(s: string): string {
  return safeWord.test(s) ? s : shQuote(s);
}

/**
 * podCreateCommand is the hubctl line that makes the same pod (spec 13 §1):
 * `hubctl pod create <name> --cluster <cluster> --gpu-product <product>
 * --gpus N --disk N --template T [--image I] [--env K=V ...] [--port P[:name] ...]
 * [--command X ...] [--arg X ...]`, one flag per item, so it matches the form.
 */
export function podCreateCommand(req: CreatePodRequest, clusterName: string): string {
  const parts = [
    "hubctl pod create",
    req.name ? word(req.name) : "<name>",
    "--cluster",
    word(clusterName),
    "--gpu-product",
    word(req.gpuProduct),
    "--gpus",
    String(req.gpus),
    "--disk",
    String(req.diskGiB),
    "--template",
    word(req.template),
  ];
  if (req.image) {
    parts.push("--image", word(req.image));
  }
  for (const [k, v] of Object.entries(req.env ?? {})) {
    parts.push("--env", word(`${k}=${v}`));
  }
  for (const p of req.ports ?? []) {
    parts.push("--port", p.name ? word(`${p.port}:${p.name}`) : String(p.port));
  }
  for (const c of req.command ?? []) {
    parts.push("--command", word(c));
  }
  for (const a of req.args ?? []) {
    parts.push("--arg", word(a));
  }
  return parts.join(" ");
}

/** PodActions are the buttons a pod shows (spec 13 §6). */
export interface PodActions {
  stop: boolean;
  start: boolean;
  restart: boolean;
  destroy: boolean;
  terminal: boolean;
}

/**
 * podActions: Stop while Running, Pending, Pulling or Failed; Start when
 * Stopped; Restart and the terminal only when Running; Destroy unless it is
 * already being deleted. Nothing for a caller who is neither owner nor admin.
 */
export function podActions(phase: PodPhase, isOwnerOrAdmin: boolean): PodActions {
  const none = { stop: false, start: false, restart: false, destroy: false, terminal: false };
  if (!isOwnerOrAdmin) {
    return none;
  }
  return {
    stop: phase === PodRunning || phase === PodPending || phase === PodPulling || phase === PodFailed,
    start: phase === PodStopped,
    restart: phase === PodRunning,
    destroy: phase !== PodDeleting,
    terminal: phase === PodRunning,
  };
}

export type PodTone = "ok" | "progress" | "info" | "idle" | "error";

/** PodPill is how a phase looks: colour, label, spinner, and whether the hub's message goes with it. */
export interface PodPill {
  tone: PodTone;
  label: string;
  spinner: boolean;
  showMessage: boolean;
}

/** podPill maps a phase to its pill (spec 13 §6). An unknown phase is grey with its own name. */
export function podPill(phase: PodPhase): PodPill {
  switch (phase) {
    case PodPending:
      return { tone: "progress", label: "Pending", spinner: false, showMessage: true };
    case PodPulling:
      return { tone: "info", label: "Pulling image", spinner: false, showMessage: false };
    case PodRunning:
      return { tone: "ok", label: "Running", spinner: false, showMessage: false };
    case PodStopping:
      return { tone: "idle", label: "Stopping", spinner: true, showMessage: false };
    case PodStopped:
      return { tone: "idle", label: "Stopped", spinner: false, showMessage: false };
    case PodFailed:
      return { tone: "error", label: "Failed", spinner: false, showMessage: true };
    case PodDeleting:
      return { tone: "idle", label: "Deleting", spinner: true, showMessage: false };
    default:
      return { tone: "idle", label: phase || "Unknown", spinner: false, showMessage: true };
  }
}

/** formatGPUHours writes gpuSeconds as hours with one decimal: 5400 → "1.5". */
export function formatGPUHours(gpuSeconds: number): string {
  return (Math.max(0, gpuSeconds) / 3600).toFixed(1);
}

/** jupyterURL is the Lab URL after `hubctl pod port-forward <name> 8888`. */
export function jupyterURL(token: string, port = 8888): string {
  return `http://localhost:${port}/lab?token=${encodeURIComponent(token)}`;
}

/** connectCommands are the Connect box's hubctl lines (spec 13 §1). */
export function connectCommands(name: string, ports: { port: number }[]): string[] {
  const n = word(name);
  return [
    `hubctl pod exec ${n}`,
    ...ports.map((p) => `hubctl pod port-forward ${n} ${p.port}`),
    `hubctl pod logs -f ${n}`,
  ];
}

/** PodField is a create form field the hub's validation errors can name. */
export type PodField =
  | "clusterId"
  | "name"
  | "template"
  | "image"
  | "gpuProduct"
  | "gpus"
  | "diskGiB"
  | "env"
  | "ports"
  | "command"
  | "args";

export type PodFieldErrors = Partial<Record<PodField | "form", string>>;

const podFields: ReadonlySet<string> = new Set<PodField>([
  "clusterId",
  "name",
  "template",
  "image",
  "gpuProduct",
  "gpus",
  "diskGiB",
  "env",
  "ports",
  "command",
  "args",
]);

// "field: msg", "ports[0].port: msg", "env.KEY: msg", `env["bad-key"]: msg`.
const podFieldRe = /^([A-Za-z][A-Za-z0-9_]*)((?:\[[^\]]*\]|\.[A-Za-z_][A-Za-z0-9_]*)*): /;

/**
 * podFieldErrors splits the hub's validation message ("field: message;
 * field: message", spec 09 §5.1) into per-field errors. A sub-path stays in
 * the text ("ports[1].port: duplicate port 22" → ports: "ports[1].port:
 * duplicate…" reads as "item 2 port: …"). Text naming no form field goes to
 * `form`.
 */
export function podFieldErrors(message: string): PodFieldErrors {
  return fieldErrors(message, podFields) as PodFieldErrors;
}

/** settingsFields are the ClusterPodSettings fields the hub's validation can name. */
export const settingsFields: ReadonlySet<string> = new Set([
  "storageClass",
  "maxDiskGiB",
  "runtimeClassName",
  "podEgressAllowCidrs",
  "httpProxy",
  "httpsProxy",
  "noProxy",
]);

/** fieldErrors is podFieldErrors for any set of field names. */
export function fieldErrors(message: string, fields: ReadonlySet<string>): Record<string, string> {
  const parts: string[] = [];
  for (const piece of message.split("; ")) {
    if (parts.length === 0 || podFieldRe.test(piece)) {
      parts.push(piece);
    } else {
      parts[parts.length - 1] += "; " + piece;
    }
  }
  const errors: Record<string, string> = {};
  const add = (field: string, text: string) => {
    errors[field] = errors[field] ? `${errors[field]}; ${text}` : text;
  };
  for (const part of parts) {
    const m = podFieldRe.exec(part);
    if (!m || !fields.has(m[1])) {
      add("form", part);
      continue;
    }
    const text = part.slice(m[0].length);
    const sub = m[2]
      .replace(/\[(\d+)\]/g, (_, i: string) => ` item ${Number(i) + 1}`)
      .replace(/\[(.*?)\]/g, " $1")
      .replace(/\./g, " ")
      .trim();
    add(m[1], sub ? `${sub}: ${text}` : text);
  }
  return errors;
}

/** PodEventRow is one row of the Events tab: a hub event or a Kubernetes event, merged. */
export interface PodEventRow {
  key: string;
  time: string;
  source: "hub" | "kubernetes";
  /** hub: the event type (pod.started); kubernetes: the reason (Scheduled). */
  type: string;
  message: string;
  actor?: string;
  /** kubernetes: Pod/<name> or PersistentVolumeClaim/<name>. */
  object?: string;
  warning: boolean;
  /** pod.admin_access: an admin who isn't the owner used exec, logs or port-forward (D7). */
  adminAccess: boolean;
}

export interface PodEvents {
  rows: PodEventRow[];
  /** The cluster is disconnected, so only the hub's own events are shown. */
  kubernetesUnavailable: boolean;
}

/**
 * podEvents turns GET /api/v1/pods/{id}/events (api.PodEventList, newest
 * first) into rows: a Kubernetes row shows its reason (Scheduled, BackOff),
 * Warning rows and pod.failed are marked, pod.admin_access is highlighted.
 */
export function podEvents(list: PodEventList | undefined): PodEvents {
  const rows = (list?.items ?? []).map((e, i): PodEventRow => {
    const kube = e.source === PodEventSourceKubernetes;
    return {
      key: `${i}-${e.source}-${e.time}`,
      time: e.time,
      source: kube ? "kubernetes" : "hub",
      type: kube ? e.reason || e.type : e.type,
      message: e.message + (kube && e.count && e.count > 1 ? ` (×${e.count})` : ""),
      actor: e.actor || undefined,
      object: kube ? e.object || undefined : undefined,
      warning: kube ? e.type === "Warning" : e.type === "pod.failed",
      adminAccess: !kube && e.type === "pod.admin_access",
    };
  });
  rows.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
  return { rows, kubernetesUnavailable: list?.kubernetesEvents === KubernetesEventsUnavailable };
}

/** maxLogLines caps the Logs tab; older lines are dropped. */
export const maxLogLines = 10_000;

export interface LogBuffer {
  lines: string[];
  /** Text after the last newline, still waiting for the rest of its line. */
  partial: string;
  /** Lines dropped from the top because of the cap. */
  dropped: number;
}

export const emptyLog: LogBuffer = { lines: [], partial: "", dropped: 0 };

/** appendLog adds a streamed chunk to the buffer, keeping at most `cap` complete lines. */
export function appendLog(buf: LogBuffer, chunk: string, cap = maxLogLines): LogBuffer {
  const text = buf.partial + chunk;
  const pieces = text.split("\n");
  const partial = pieces.pop() ?? "";
  if (pieces.length === 0) {
    return { ...buf, partial };
  }
  let lines = buf.lines.concat(pieces.map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l)));
  let dropped = buf.dropped;
  if (lines.length > cap) {
    dropped += lines.length - cap;
    lines = lines.slice(lines.length - cap);
  }
  return { lines, partial, dropped };
}

/** logText is the buffer as a file, for Download. */
export function logText(buf: LogBuffer): string {
  const body = buf.lines.join("\n");
  return buf.partial ? `${body}${body ? "\n" : ""}${buf.partial}` : body ? body + "\n" : "";
}

/** podLogsPath is the logs stream URL (spec 13 §5.5). */
export function podLogsPath(id: string, opts: { follow: boolean; previous: boolean; tailLines?: number }): string {
  const p = new URLSearchParams();
  p.set("follow", String(opts.follow));
  p.set("tailLines", String(opts.tailLines ?? 500));
  if (opts.previous) {
    p.set("previous", "true");
  }
  return `/api/v1/pods/${encodeURIComponent(id)}/logs?${p}`;
}

/** maskValue hides an env value on the Overview: the keys show, the values don't. */
export function maskValue(v: string): string {
  return v === "" ? "" : "••••••";
}

/** PodFormValues is the create form as typed. */
export interface PodFormValues {
  name: string;
  template: string;
  gpus: number;
  diskGiB: number;
  image: string;
  env: { key: string; value: string }[];
  /** pathMode: "" (strip the /p/ prefix, the default) or "keep" (spec 13 §10.2). */
  ports: { port: string; name: string; pathMode: string }[];
  command: string;
  args: string;
}

/** initialPodForm fills the form from a template: its default disk and ports, a generated name. */
export function initialPodForm(t: PodTemplate | undefined, random: () => number = Math.random): PodFormValues {
  return {
    name: t ? defaultPodName(t.id, random) : "",
    template: t?.id ?? "",
    gpus: 1,
    diskGiB: t?.defaultDiskGiB ?? MinPodDiskGiB,
    image: "",
    env: [],
    ports: (t?.ports ?? []).map((p) => ({ port: String(p.port), name: p.name ?? "", pathMode: p.pathMode === PathKeep ? PathKeep : "" })),
    command: "",
    args: "",
  };
}

/**
 * buildPodRequest checks the form as api CreatePodRequest.Validate does and
 * builds the request. Ports equal to the template's are still sent (the hub
 * treats them the same); command and args only when typed.
 */
export function buildPodRequest(
  v: PodFormValues,
  offer: Pick<GPUOffer, "clusterId" | "gpuProduct" | "maxGpusPerPod" | "maxDiskGiB">,
  t: Pick<PodTemplate, "id" | "minDiskGiB" | "custom"> | undefined,
): { request: CreatePodRequest; errors: PodFieldErrors } {
  const errors: PodFieldErrors = {};
  const nameErr = nameError(v.name);
  if (nameErr) {
    errors.name = nameErr;
  }
  if (!t) {
    errors.template = "Pick a template";
  }
  const maxGpus = maxGpusChoice(offer);
  if (!Number.isInteger(v.gpus) || v.gpus < 1 || v.gpus > maxGpus) {
    errors.gpus = `1 to ${maxGpus}`;
  }
  const minDisk = Math.max(MinPodDiskGiB, t?.minDiskGiB ?? 0);
  const maxDisk = Math.min(MaxPodDiskGiB, offer.maxDiskGiB || MaxPodDiskGiB);
  if (!Number.isInteger(v.diskGiB) || v.diskGiB < minDisk || v.diskGiB > maxDisk) {
    errors.diskGiB = `${minDisk} to ${maxDisk} GiB`;
  }
  const image = t?.custom ? v.image.trim() : "";
  if (t?.custom && image === "") {
    errors.image = "Image is required for a custom pod";
  } else if (image.length > MaxImageRefLen) {
    errors.image = `At most ${MaxImageRefLen} characters`;
  }
  const env: Record<string, string> = {};
  const envRows = v.env.filter((r) => r.key !== "" || r.value !== "");
  if (envRows.length > MaxPodEnv) {
    errors.env = `At most ${MaxPodEnv} variables`;
  }
  for (const r of envRows) {
    const e = envKeyError(r.key) ?? (r.key in env ? "Duplicate name" : undefined);
    if (e) {
      errors.env ??= `${r.key || "(empty)"}: ${e}`;
    }
    env[r.key] = r.value;
  }
  const ports: PodPort[] = [];
  const portRows = v.ports.filter((r) => r.port !== "" || r.name !== "");
  if (portRows.length > MaxPodPorts) {
    errors.ports = `At most ${MaxPodPorts} ports`;
  }
  for (const r of portRows) {
    const n = Number(r.port);
    const e = !/^\d+$/.test(r.port) || n < 1 || n > 65535
      ? `${r.port || "(empty)"}: must be between 1 and 65535`
      : reservedPortError(n) ??
        (ports.some((p) => p.port === n)
        ? `duplicate port ${n}`
        : portNameError(r.name) && `${r.name}: ${portNameError(r.name)}`);
    if (e) {
      errors.ports ??= e;
    }
    const port: PodPort = r.name ? { port: n, name: r.name } : { port: n };
    if (r.pathMode === PathKeep) {
      port.pathMode = PathKeep;
    }
    ports.push(port);
  }
  const command = splitLines(v.command);
  const args = splitLines(v.args);
  for (const [field, items] of [["command", command], ["args", args]] as const) {
    if (items.length > MaxPodArgs) {
      errors[field] = `At most ${MaxPodArgs} items`;
    } else if (items.some((i) => i.length > MaxPodArgLen)) {
      errors[field] = `Items are at most ${MaxPodArgLen} characters`;
    }
  }
  const request: CreatePodRequest = {
    clusterId: offer.clusterId,
    name: v.name,
    template: t?.id ?? "",
    gpuProduct: offer.gpuProduct,
    gpus: v.gpus,
    diskGiB: v.diskGiB,
  };
  if (image) {
    request.image = image;
  }
  if (envRows.length > 0) {
    request.env = env;
  }
  if (portRows.length > 0) {
    request.ports = ports;
  }
  if (command.length > 0) {
    request.command = command;
  }
  if (args.length > 0) {
    request.args = args;
  }
  return { request, errors };
}
