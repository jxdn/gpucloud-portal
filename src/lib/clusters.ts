// Small helpers for the cluster pages.

/**
 * agentUninstallCommand removes the agent from a cluster. Deleting a cluster
 * in the hub does not uninstall anything (spec 09 §6.5); the install manifest
 * labels every object it creates outside hub-workloads with this label.
 */
export const agentUninstallCommand =
  "kubectl delete namespace,clusterrole,clusterrolebinding -l app.kubernetes.io/name=hub-agent";

/** caFileName is the name the install command's `--cacert` expects (doc 11 §2.5). */
export const caFileName = "gpucloud-ca.pem";

/**
 * caCheckCommands are the shell commands that print the downloaded CA file's
 * SHA-256, to compare with the fingerprint from GET /api/v1/system/ca (a hash
 * of the file's bytes, not openssl's certificate fingerprint).
 */
export const caCheckCommands = {
  linux: `sha256sum ${caFileName}`,
  macos: `shasum -a 256 ${caFileName}`,
} as const;

/**
 * deleteConfirmed reports whether the typed text matches the cluster name
 * exactly (surrounding spaces from a paste are ignored).
 */
export function deleteConfirmed(typed: string, name: string): boolean {
  return name !== "" && typed.trim() === name;
}

/** clusterNames maps cluster IDs to names, for linking events. */
export function clusterNames(clusters: readonly { id: string; name: string }[] | undefined): Map<string, string> {
  return new Map((clusters ?? []).map((c) => [c.id, c.name]));
}
