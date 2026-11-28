import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Runtime } from "../api/types.ts";
import {
  emptyDeployValues,
  hubFieldErrors,
  isQuantity,
  modelError,
  parseEnv,
  parseExtraArgs,
  splitLlamaCPPModel,
  validateDeploy,
  type DeployValues,
} from "./deploy.ts";

const rt = (id: string, over: Partial<Runtime> = {}): Runtime => ({
  id,
  displayName: id,
  description: "",
  image: "img",
  modelHint: "",
  defaultGpus: 0,
  requiresGpu: false,
  defaultCpu: "1",
  defaultMemory: "1Gi",
  ...over,
});

const runtimes = [
  rt("vllm", { displayName: "vLLM (GPU)", requiresGpu: true, defaultGpus: 1 }),
  rt("llamacpp"),
  rt("mock"),
];

const valid: DeployValues = {
  ...emptyDeployValues,
  clusterId: "c-k3jax2m4pq",
  name: "echo",
  runtime: "mock",
  model: "anything",
};

describe("parseEnv", () => {
  it("reads KEY=value lines, keeping the value as typed", () => {
    assert.deepEqual(parseEnv("A=1\nB_2 = x=y \n\n# comment\n  C=\nHF_HOME=/tmp/hf"), {
      env: { A: "1", B_2: " x=y ", C: "", HF_HOME: "/tmp/hf" },
      errors: [],
    });
  });

  it("accepts CRLF", () => {
    assert.deepEqual(parseEnv("A=1\r\nB=2\r\n").env, { A: "1", B: "2" });
  });

  it("names the line of each problem", () => {
    const { errors } = parseEnv("A=1\nnovalue\n1BAD=x\n=x\nA=2\nOK=fine");
    assert.deepEqual(errors, [
      "Line 2: expected KEY=value",
      `Line 3: invalid variable name "1BAD": use letters, digits and '_', not starting with a digit`,
      "Line 4: the variable name is missing",
      "Line 5: A is set twice",
    ]);
  });

  it("enforces the value length and entry count limits", () => {
    assert.match(parseEnv(`BIG=${"x".repeat(4097)}`).errors[0], /longer than 4096/);
    assert.deepEqual(parseEnv(`OK=${"x".repeat(4096)}`).errors, []);
    const many = Array.from({ length: 33 }, (_, i) => `K${i}=v`).join("\n");
    assert.deepEqual(parseEnv(many).errors, ["At most 32 variables allowed, got 33"]);
  });

  it("is empty for empty text", () => {
    assert.deepEqual(parseEnv(""), { env: {}, errors: [] });
  });
});

describe("parseExtraArgs", () => {
  it("takes one trimmed argument per line, skipping blanks", () => {
    assert.deepEqual(parseExtraArgs("--max-model-len=2048\n\n  --dtype half  \r\n"), ["--max-model-len=2048", "--dtype half"]);
    assert.deepEqual(parseExtraArgs(""), []);
  });
});

describe("isQuantity", () => {
  for (const q of ["1", "500m", "0.5", ".5", "16Gi", "2G", "1e3", "100Mi", "+1"]) {
    it(`accepts ${q}`, () => assert.equal(isQuantity(q), true));
  }
  for (const q of ["", "abc", "1 Gi", "16GB", "Gi", "1.2.3", "1ki"]) {
    it(`rejects ${JSON.stringify(q)}`, () => assert.equal(isQuantity(q), false));
  }
});

describe("splitLlamaCPPModel (mirrors api.SplitLlamaCPPModel)", () => {
  it("splits owner/repo:file.gguf", () => {
    assert.deepEqual(splitLlamaCPPModel("Qwen/Qwen2.5-0.5B-Instruct-GGUF:qwen2.5-0.5b-instruct-q4_k_m.gguf"), {
      repo: "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
      file: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
    });
    assert.ok(splitLlamaCPPModel("a/b:c.GGUF"));
  });
  for (const m of ["a/b", "b:c.gguf", "/b:c.gguf", "a/:c.gguf", "a/b/c:d.gguf", "a/b:.gguf", "a/b:c.bin", "a/b:x/c.gguf"]) {
    it(`rejects ${m}`, () => assert.equal(splitLlamaCPPModel(m), undefined));
  }
});

describe("modelError", () => {
  it("mirrors the hub's model rules", () => {
    assert.equal(modelError("mock", ""), "Model is required");
    assert.match(modelError("mock", "x".repeat(257)) ?? "", /at most 256/);
    assert.match(modelError("mock", "a b") ?? "", /spaces/);
    assert.match(modelError("vllm", "--help") ?? "", /start with '-'/);
    assert.match(modelError("llamacpp", "Qwen/Qwen2.5-1.5B-Instruct") ?? "", /<owner>\/<repo>:<file.gguf>/);
    assert.equal(modelError("vllm", "Qwen/Qwen2.5-1.5B-Instruct"), undefined);
  });
});

describe("validateDeploy", () => {
  it("builds the minimal request, leaving defaults to the hub", () => {
    const r = validateDeploy({ ...valid, replicas: "" }, runtimes);
    assert.deepEqual(r.errors, {});
    assert.deepEqual(r.request, { clusterId: "c-k3jax2m4pq", name: "echo", runtime: "mock", model: "anything" });
  });

  it("includes every optional field that is set", () => {
    const r = validateDeploy(
      {
        ...valid,
        model: "  anything  ",
        gpus: "0",
        replicas: "2",
        cpu: "500m",
        memory: "64Mi",
        extraArgs: "--a\n--b=1",
        env: "X=1",
      },
      runtimes,
    );
    assert.deepEqual(r.request, {
      clusterId: "c-k3jax2m4pq",
      name: "echo",
      runtime: "mock",
      model: "anything",
      gpus: 0,
      replicas: 2,
      cpu: "500m",
      memory: "64Mi",
      extraArgs: ["--a", "--b=1"],
      env: { X: "1" },
    });
  });

  it("reports every field error at once", () => {
    const r = validateDeploy(
      {
        clusterId: "",
        name: "Bad_Name",
        runtime: "",
        model: "",
        gpus: "9",
        replicas: "5",
        cpu: "lots",
        memory: "16GB",
        extraArgs: Array.from({ length: 33 }, (_, i) => `--a${i}`).join("\n"),
        env: "nope",
      },
      runtimes,
    );
    assert.equal(r.request, undefined);
    assert.deepEqual(Object.keys(r.errors).sort(), [
      "clusterId",
      "cpu",
      "env",
      "extraArgs",
      "gpus",
      "memory",
      "model",
      "name",
      "replicas",
      "runtime",
    ]);
  });

  it("rejects an unknown runtime", () => {
    assert.match(validateDeploy({ ...valid, runtime: "tgi" }, runtimes).errors.runtime ?? "", /Unknown runtime "tgi"/);
  });

  it("needs a GPU for runtimes that require one", () => {
    const base = { ...valid, runtime: "vllm", model: "Qwen/Qwen2.5-1.5B-Instruct" };
    assert.match(validateDeploy({ ...base, gpus: "0" }, runtimes).errors.gpus ?? "", /vLLM \(GPU\) needs at least 1 GPU/);
    assert.equal(validateDeploy({ ...base, gpus: "" }, runtimes).errors.gpus, undefined, "default is 1");
    assert.equal(validateDeploy({ ...base, gpus: "2" }, runtimes).request?.gpus, 2);
  });

  it("rejects non-integer counts", () => {
    const r = validateDeploy({ ...valid, gpus: "1.5", replicas: "-1" }, runtimes);
    assert.ok(r.errors.gpus);
    assert.ok(r.errors.replicas);
    assert.ok(validateDeploy({ ...valid, replicas: "0" }, runtimes).errors.replicas);
    assert.equal(validateDeploy({ ...valid, replicas: "4" }, runtimes).errors.replicas, undefined);
  });

  it("checks llama.cpp model references", () => {
    assert.ok(validateDeploy({ ...valid, runtime: "llamacpp", model: "Qwen/x" }, runtimes).errors.model);
    assert.deepEqual(
      validateDeploy({ ...valid, runtime: "llamacpp", model: "Qwen/x-GGUF:x.gguf" }, runtimes).errors,
      {},
    );
  });
});

describe("hubFieldErrors", () => {
  it("splits the hub's message per field", () => {
    assert.deepEqual(
      hubFieldErrors(
        "name: must be 1-32 lowercase letters; runtime: unknown runtime \"x\" (available: llamacpp, mock); gpus: must be between 0 and 8",
      ),
      {
        name: "must be 1-32 lowercase letters",
        runtime: 'unknown runtime "x" (available: llamacpp, mock)',
        gpus: "must be between 0 and 8",
      },
    );
  });

  it("maps indexed and keyed sub-fields to their field", () => {
    assert.deepEqual(
      hubFieldErrors("extraArgs[2]: must be at most 256 characters; env.FOO: value must be at most 4096 characters; env: invalid variable name \"1X\""),
      {
        extraArgs: "item 3 must be at most 256 characters",
        env: 'FOO: value must be at most 4096 characters; invalid variable name "1X"',
      },
    );
  });

  it("keeps '; ' inside a message", () => {
    assert.deepEqual(hubFieldErrors('env: invalid variable name "A; B"; model: is required'), {
      env: 'invalid variable name "A; B"',
      model: "is required",
    });
  });

  it("puts text without a known field in form", () => {
    assert.deepEqual(hubFieldErrors("render: image missing"), { form: "render: image missing" });
    assert.deepEqual(hubFieldErrors("something went wrong"), { form: "something went wrong" });
  });
});
