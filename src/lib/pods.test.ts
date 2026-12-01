import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appendLog,
  buildPodRequest,
  initialPodForm,
  connectCommands,
  cudaAtLeast,
  defaultPodName,
  emptyLog,
  envKeyError,
  fieldErrors,
  settingsFields,
  formatBytes,
  formatGiB,
  formatGPUHours,
  formatVCPU,
  gibToMiB,
  isFiltered,
  jupyterURL,
  logText,
  maxGpusChoice,
  mibToGiB,
  offerQueryToParams,
  offerTitle,
  parseCUDA,
  parseOfferQuery,
  podActions,
  podCreateCommand,
  podEvents,
  podFieldErrors,
  podLogsPath,
  podPill,
  podRefetchMs,
  portNameError,
  splitLines,
  templateDisabledReason,
} from "./pods.ts";
import { isValidName } from "./names.ts";

describe("offer query", () => {
  it("round-trips every filter", () => {
    const q = { model: "H100", gpus: 2, vramMin: 81920, cudaMin: "12.8", diskMin: 100, cluster: "c-abc", sort: "vram" as const };
    const p = offerQueryToParams(q);
    assert.equal(p.toString(), "model=H100&gpus=2&vramMin=81920&cudaMin=12.8&diskMin=100&cluster=c-abc&sort=vram");
    assert.deepEqual(parseOfferQuery(p), q);
    assert.deepEqual(parseOfferQuery(offerQueryToParams({})), {});
  });

  it("drops unknown and malformed values", () => {
    const q = parseOfferQuery(
      new URLSearchParams("model=RTX4090&gpus=9&vramMin=-1&cudaMin=12&diskMin=abc&sort=price&extra=1"),
    );
    assert.deepEqual(q, {});
    assert.deepEqual(parseOfferQuery(new URLSearchParams("model=h100&gpus=0&diskMin=99999")), {});
    assert.deepEqual(parseOfferQuery(new URLSearchParams("cudaMin=12.10&gpus=8")), { cudaMin: "12.10", gpus: 8 });
  });

  it("knows whether a filter is set", () => {
    assert.equal(isFiltered({}), false);
    assert.equal(isFiltered({ sort: "free" }), false);
    assert.equal(isFiltered({ gpus: 1 }), true);
  });
});

describe("units", () => {
  it("converts GiB and MiB", () => {
    assert.equal(gibToMiB(80), 81920);
    assert.equal(mibToGiB(81920), 80);
    assert.equal(gibToMiB(mibToGiB(49152)), 49152);
    assert.equal(formatGiB(81559), "79.6 GiB");
    assert.equal(formatGiB(46068), "45 GiB");
    assert.equal(formatGiB(143771), "140.4 GiB");
  });

  it("formats bytes and vCPU", () => {
    assert.equal(formatBytes(200 * 2 ** 30), "200 GiB");
    assert.equal(formatBytes(512 * 2 ** 20), "512 MiB");
    assert.equal(formatVCPU(16000), "16 vCPU");
    assert.equal(formatVCPU(7500), "7.5 vCPU");
  });

  it("writes GPU-hours with one decimal", () => {
    assert.equal(formatGPUHours(0), "0.0");
    assert.equal(formatGPUHours(5400), "1.5");
    assert.equal(formatGPUHours(3600 * 8 * 3), "24.0");
    assert.equal(formatGPUHours(-5), "0.0");
  });
});

describe("CUDA", () => {
  it("compares as integers", () => {
    assert.equal(cudaAtLeast({ major: 12, minor: 10 }, { major: 12, minor: 4 }), true);
    assert.equal(cudaAtLeast({ major: 12, minor: 4 }, { major: 12, minor: 8 }), false);
    assert.equal(cudaAtLeast({ major: 13, minor: 0 }, { major: 12, minor: 8 }), true);
    assert.equal(cudaAtLeast({ major: 12, minor: 8 }, { major: 12, minor: 8 }), true);
    assert.deepEqual(parseCUDA("12.4"), { major: 12, minor: 4 });
    assert.equal(parseCUDA("12"), undefined);
    assert.equal(parseCUDA(undefined), undefined);
  });
});

describe("offers", () => {
  it("titles an offer with its variant", () => {
    assert.equal(offerTitle({ model: "H100", variant: "80GB HBM3" }), "H100 · 80GB HBM3");
    assert.equal(offerTitle({ model: "A40" }), "A40");
  });

  it("lets a pod wait for GPUs when none is free", () => {
    assert.equal(maxGpusChoice({ maxGpusPerPod: 4 }), 4);
    assert.equal(maxGpusChoice({ maxGpusPerPod: 0 }), 8);
  });
});

describe("templateDisabledReason", () => {
  const offer = { cuda: "12.4", cudaMajor: 12, cudaMinor: 4, gpuMemoryMiB: 46068 };
  it("explains a CUDA too old", () => {
    assert.equal(
      templateDisabledReason({ minCuda: { major: 12, minor: 8 } }, offer),
      "needs CUDA 12.8; this offer has 12.4",
    );
  });
  it("explains too little GPU memory", () => {
    assert.equal(
      templateDisabledReason({ minCuda: { major: 12, minor: 4 }, minVramMiB: 81920 }, offer),
      "needs 80 GiB of GPU memory; this offer has 45 GiB",
    );
  });
  it("allows a template that fits", () => {
    assert.equal(templateDisabledReason({ minCuda: { major: 12, minor: 4 } }, offer), undefined);
    assert.equal(
      templateDisabledReason({ minCuda: { major: 12, minor: 8 } }, { ...offer, cuda: "12.10", cudaMinor: 10 }),
      undefined,
    );
  });
});

describe("defaultPodName", () => {
  it("is <template>-<4 random> and a valid name", () => {
    assert.equal(defaultPodName("pytorch", () => 0), "pytorch-aaaa");
    const n = defaultPodName("jupyter-pytorch");
    assert.match(n, /^jupyter-pytorch-[a-z0-9]{4}$/);
    assert.ok(isValidName(defaultPodName("a-very-long-template-name-that-goes-on-and-on")));
    assert.equal(defaultPodName("", () => 0.99), "pod-9999");
  });
});

describe("envKeyError", () => {
  it("follows the hub's rule", () => {
    assert.equal(envKeyError("HF_HOME"), undefined);
    assert.equal(envKeyError("_x1"), undefined);
    assert.equal(envKeyError(""), "Name is required");
    assert.match(envKeyError("1ABC") ?? "", /not starting with a digit/);
    assert.match(envKeyError("MY-VAR") ?? "", /letters, digits and _/);
    assert.match(envKeyError("NVIDIA_VISIBLE_DEVICES") ?? "", /reserved/);
    assert.match(envKeyError("nvidia_driver_capabilities") ?? "", /reserved/);
    assert.equal(envKeyError("NVIDIAX"), undefined);
  });

  it("checks port names", () => {
    assert.equal(portNameError(""), undefined);
    assert.equal(portNameError("jupyter"), undefined);
    assert.ok(portNameError("8888"));
    assert.ok(portNameError("a--b"));
    assert.ok(portNameError("Jupyter"));
    assert.ok(portNameError("a-very-long-port-name"));
  });

  it("splits lines", () => {
    assert.deepEqual(splitLines("python\n -m http.server \n\n8000\n"), ["python", "-m http.server", "8000"]);
  });
});

describe("podCreateCommand", () => {
  const req = {
    clusterId: "c-abc",
    name: "pytorch-x1y2",
    template: "pytorch",
    gpuProduct: "NVIDIA-H100-80GB-HBM3",
    gpus: 2,
    diskGiB: 100,
  };
  it("writes the minimal line", () => {
    assert.equal(
      podCreateCommand(req, "edge-1"),
      "hubctl pod create pytorch-x1y2 --cluster edge-1 --gpu-product NVIDIA-H100-80GB-HBM3 --gpus 2 --disk 100 --template pytorch",
    );
  });
  it("adds image, env and ports, quoting what needs it", () => {
    assert.equal(
      podCreateCommand(
        {
          ...req,
          template: "custom",
          image: "ghcr.io/me/img:1.0",
          env: { HF_HOME: "/workspace/hf", GREETING: "it's me" },
          ports: [{ port: 8888, name: "jupyter" }, { port: 6006 }],
        },
        "edge-1",
      ),
      "hubctl pod create pytorch-x1y2 --cluster edge-1 --gpu-product NVIDIA-H100-80GB-HBM3 --gpus 2 --disk 100" +
        " --template custom --image ghcr.io/me/img:1.0 --env HF_HOME=/workspace/hf --env 'GREETING=it'\\''s me'" +
        " --port 8888:jupyter --port 6006",
    );
  });
  it("adds one --command and --arg per item, quoting what needs it", () => {
    assert.equal(
      podCreateCommand({ ...req, command: ["python", "-m", "http.server"], args: ["--bind", "0.0.0.0", "it's"] }, "edge-1"),
      "hubctl pod create pytorch-x1y2 --cluster edge-1 --gpu-product NVIDIA-H100-80GB-HBM3 --gpus 2 --disk 100" +
        " --template pytorch --command python --command -m --command http.server" +
        " --arg --bind --arg 0.0.0.0 --arg 'it'\\''s'",
    );
  });

  it("writes named ports as P:name", () => {
    assert.match(podCreateCommand({ ...req, ports: [{ port: 8888, name: "jupyter" }, { port: 22 }] }, "e"), / --port 8888:jupyter --port 22$/);
  });

  it("shows a placeholder before a name is typed", () => {
    assert.match(podCreateCommand({ ...req, name: "" }, "edge-1"), /^hubctl pod create <name> /);
  });
});

describe("podActions", () => {
  const cases: [string, string][] = [
    // phase, then the enabled actions: s(top) S(tart) r(estart) d(estroy) t(erminal)
    ["Pending", "s d"],
    ["Pulling", "s d"],
    ["Running", "s r d t"],
    ["Stopping", "d"],
    ["Stopped", "S d"],
    ["Failed", "s d"],
    ["Deleting", ""],
  ];
  for (const [phase, want] of cases) {
    it(phase, () => {
      const a = podActions(phase, true);
      const got = [a.stop && "s", a.start && "S", a.restart && "r", a.destroy && "d", a.terminal && "t"]
        .filter(Boolean)
        .join(" ");
      assert.equal(got, want);
      assert.deepEqual(Object.values(podActions(phase, false)), [false, false, false, false, false]);
    });
  }
});

describe("podRefetchMs", () => {
  it("polls faster while the phase changes", () => {
    assert.equal(podRefetchMs("Pending"), 2000);
    assert.equal(podRefetchMs("Stopping"), 2000);
    assert.equal(podRefetchMs(undefined), 2000);
    assert.equal(podRefetchMs("Running"), 10000);
    assert.equal(podRefetchMs("Stopped"), 10000);
  });
});

describe("podPill", () => {
  it("maps every phase", () => {
    const got = ["Pending", "Pulling", "Running", "Stopping", "Stopped", "Failed", "Deleting"].map((p) => {
      const x = podPill(p);
      return `${p}:${x.tone}:${x.label}:${x.spinner ? "spin" : ""}:${x.showMessage ? "msg" : ""}`;
    });
    assert.deepEqual(got, [
      "Pending:progress:Pending::msg",
      "Pulling:info:Pulling image::",
      "Running:ok:Running::",
      "Stopping:idle:Stopping:spin:",
      "Stopped:idle:Stopped::",
      "Failed:error:Failed::msg",
      "Deleting:idle:Deleting:spin:",
    ]);
  });
  it("keeps an unknown phase visible", () => {
    assert.deepEqual(podPill("Hibernating"), { tone: "idle", label: "Hibernating", spinner: false, showMessage: true });
  });
});

describe("connect", () => {
  it("lists the hubctl lines", () => {
    assert.deepEqual(connectCommands("jl-1", [{ port: 8888 }]), [
      "hubctl pod exec jl-1",
      "hubctl pod port-forward jl-1 8888",
      "hubctl pod logs -f jl-1",
    ]);
  });
  it("builds the Jupyter URL", () => {
    assert.equal(jupyterURL("ab c"), "http://localhost:8888/lab?token=ab%20c");
  });
});

describe("podFieldErrors", () => {
  it("maps fields and sub-paths", () => {
    assert.deepEqual(
      podFieldErrors(
        'name: must be 1-32 lowercase letters; ports[1].port: duplicate port 22; env["bad-key"]: names must match [A-Za-z_][A-Za-z0-9_]*; gpus: no node has 8 GPUs; desired: odd',
      ),
      {
        name: "must be 1-32 lowercase letters",
        ports: "item 2 port: duplicate port 22",
        env: '"bad-key": names must match [A-Za-z_][A-Za-z0-9_]*',
        gpus: "no node has 8 GPUs",
        form: "desired: odd",
      },
    );
    assert.deepEqual(podFieldErrors("env.NVIDIA_X: reserved"), { env: "NVIDIA_X: reserved" });
    assert.deepEqual(podFieldErrors("something broke"), { form: "something broke" });
    assert.deepEqual(fieldErrors("podEgressAllowCidrs[0]: invalid CIDR 10.0.0/8", settingsFields), {
      podEgressAllowCidrs: "item 1: invalid CIDR 10.0.0/8",
    });
  });
});

describe("podEvents", () => {
  const items = [
    { source: "hub", time: "2026-11-29T10:05:00Z", type: "pod.admin_access", message: "admin opened exec", actor: "local:admin" },
    { source: "kubernetes", time: "2026-11-29T10:03:00Z", type: "Warning", reason: "BackOff", message: "back-off", count: 3, object: "Pod/pod-x-0" },
    { source: "kubernetes", time: "2026-11-29T10:01:00Z", type: "Normal", reason: "Scheduled", message: "assigned to gpu-1", object: "Pod/pod-x-0" },
    { source: "hub", time: "2026-11-29T10:00:00Z", type: "pod.created", message: "created", actor: "local:ann" },
  ];

  it("reads a PodEventList, newest first", () => {
    const e = podEvents({ items: [...items].reverse(), kubernetesEvents: "available" });
    assert.deepEqual(
      e.rows.map((r) => `${r.source}:${r.type}${r.warning ? "!" : ""}${r.adminAccess ? "*" : ""}`),
      ["hub:pod.admin_access*", "kubernetes:BackOff!", "kubernetes:Scheduled", "hub:pod.created"],
    );
    assert.equal(e.rows[1].message, "back-off (×3)");
    assert.equal(e.rows[1].object, "Pod/pod-x-0");
    assert.equal(e.rows[0].actor, "local:admin");
    assert.equal(e.kubernetesUnavailable, false);
  });

  it("notes when Kubernetes events are unavailable", () => {
    const e = podEvents({ items: items.filter((i) => i.source === "hub"), kubernetesEvents: "unavailable" });
    assert.equal(e.kubernetesUnavailable, true);
    assert.equal(e.rows.length, 2);
  });

  it("marks a failed pod and tolerates an empty answer", () => {
    const e = podEvents({ items: [{ source: "hub", time: "2026-11-29T10:00:00Z", type: "pod.failed", message: "x" }], kubernetesEvents: "available" });
    assert.equal(e.rows[0].warning, true);
    assert.deepEqual(podEvents(undefined), { rows: [], kubernetesUnavailable: false });
    assert.deepEqual(podEvents({ items: [], kubernetesEvents: "available" }), { rows: [], kubernetesUnavailable: false });
  });
});

describe("logs", () => {
  it("joins chunks into lines and keeps the partial one", () => {
    let b = appendLog(emptyLog, "one\ntw");
    assert.deepEqual(b, { lines: ["one"], partial: "tw", dropped: 0 });
    b = appendLog(b, "o\r\nthree\n");
    assert.deepEqual(b, { lines: ["one", "two", "three"], partial: "", dropped: 0 });
    assert.equal(logText(b), "one\ntwo\nthree\n");
    assert.equal(logText(appendLog(b, "four")), "one\ntwo\nthree\nfour");
    assert.equal(logText(emptyLog), "");
  });

  it("caps the lines", () => {
    const b = appendLog(appendLog(emptyLog, "1\n2\n3\n", 2), "4\n", 2);
    assert.deepEqual(b, { lines: ["3", "4"], partial: "", dropped: 2 });
  });

  it("builds the stream path", () => {
    assert.equal(podLogsPath("pod-abc", { follow: true, previous: false }), "/api/v1/pods/pod-abc/logs?follow=true&tailLines=500");
    assert.equal(
      podLogsPath("pod-abc", { follow: false, previous: true }),
      "/api/v1/pods/pod-abc/logs?follow=false&tailLines=500&previous=true",
    );
  });
});

describe("buildPodRequest", () => {
  const offer = { clusterId: "c-1", gpuProduct: "NVIDIA-H100-80GB-HBM3", maxGpusPerPod: 4, maxDiskGiB: 200 };
  const tmpl = { id: "jupyter-pytorch", displayName: "", description: "", image: "x", minCuda: { major: 12, minor: 4 }, defaultDiskGiB: 50, minDiskGiB: 20, ports: [{ port: 8888, name: "jupyter" }] };

  it("starts from the template", () => {
    const v = initialPodForm(tmpl, () => 0);
    assert.deepEqual(v, { name: "jupyter-pytorch-aaaa", template: "jupyter-pytorch", gpus: 1, diskGiB: 50, image: "", env: [], ports: [{ port: "8888", name: "jupyter", pathMode: "" }], command: "", args: "" });
    const { request, errors } = buildPodRequest(v, offer, tmpl);
    assert.deepEqual(errors, {});
    assert.deepEqual(request, { clusterId: "c-1", name: "jupyter-pytorch-aaaa", template: "jupyter-pytorch", gpuProduct: "NVIDIA-H100-80GB-HBM3", gpus: 1, diskGiB: 50, ports: [{ port: 8888, name: "jupyter" }] });
  });

  it("checks every field", () => {
    const v = { ...initialPodForm(tmpl), name: "Bad", gpus: 5, diskGiB: 10, env: [{ key: "NVIDIA_X", value: "1" }], ports: [{ port: "70000", name: "", pathMode: "" }], command: "a\n".repeat(33) };
    const { errors } = buildPodRequest(v, offer, { ...tmpl, custom: true });
    assert.deepEqual(Object.keys(errors).sort(), ["command", "diskGiB", "env", "gpus", "image", "name", "ports"]);
    assert.equal(errors.gpus, "1 to 4");
    assert.equal(errors.diskGiB, "20 to 200 GiB");
  });

  it("refuses the SSH port 2222 with the hub's text", () => {
    const v = { ...initialPodForm(tmpl, () => 0), ports: [{ port: "2222", name: "", pathMode: "" }] };
    assert.equal(buildPodRequest(v, offer, tmpl).errors.ports, "port 2222 is reserved for SSH");
  });

  it("allows up to 8 GPUs when none is free, and sends env, image, command", () => {
    const v = { ...initialPodForm(tmpl), gpus: 8, image: " ghcr.io/me/x:1 ", env: [{ key: "A", value: "1" }, { key: "", value: "" }], ports: [], command: "python\n-m x" };
    const { request, errors } = buildPodRequest(v, { ...offer, maxGpusPerPod: 0 }, { ...tmpl, custom: true });
    assert.deepEqual(errors, {});
    assert.equal(request.image, "ghcr.io/me/x:1");
    assert.deepEqual(request.env, { A: "1" });
    assert.deepEqual(request.command, ["python", "-m x"]);
    assert.equal(request.ports, undefined);
  });
});

describe("pathMode (spec 13 §10.2)", () => {
  const offer = { clusterId: "c-1", gpuProduct: "NVIDIA-H100-80GB-HBM3", maxGpusPerPod: 4, maxDiskGiB: 200 };
  const tmpl = { id: "code", displayName: "", description: "", image: "x", minCuda: { major: 12, minor: 4 }, defaultDiskGiB: 50, minDiskGiB: 20, ports: [{ port: 8080, name: "code", pathMode: "keep" }, { port: 6006 }] };

  it("takes the template's modes and sends keep only", () => {
    const v = initialPodForm(tmpl, () => 0);
    assert.deepEqual(v.ports, [{ port: "8080", name: "code", pathMode: "keep" }, { port: "6006", name: "", pathMode: "" }]);
    const { request } = buildPodRequest(v, offer, tmpl);
    assert.deepEqual(request.ports, [{ port: 8080, name: "code", pathMode: "keep" }, { port: 6006 }]);
  });

  it("strips by default", () => {
    const v = { ...initialPodForm(tmpl), ports: [{ port: "7860", name: "", pathMode: "" }] };
    assert.deepEqual(buildPodRequest(v, offer, tmpl).request.ports, [{ port: 7860 }]);
  });
});
