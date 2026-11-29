import { PageHeader } from "@/components/PageHeader";
import { Placeholder } from "@/components/Placeholder";

/**
 * PodsPlaceholderPage stands in for the GPU pods pages (spec 13 §6) while
 * the gpuPodsEnabled flag shows them early. P1-5 replaces it.
 */
export function PodsPlaceholderPage({ page }: { page: "offers" | "pods" }) {
  return page === "offers" ? (
    <>
      <PageHeader title="Offers" description="Free GPUs by model, ready to start a pod from a template." />
      <Placeholder task="P1-5">GPU offers will be listed here.</Placeholder>
    </>
  ) : (
    <>
      <PageHeader title="My pods" description="Your GPU pods: status, terminal and logs." />
      <Placeholder task="P1-5">Your pods will be listed here.</Placeholder>
    </>
  );
}
