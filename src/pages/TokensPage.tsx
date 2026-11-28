import { PageHeader } from "@/components/PageHeader";
import { Placeholder } from "@/components/Placeholder";

export function TokensPage() {
  return (
    <>
      <PageHeader title="API tokens" description="Personal tokens for hubctl, kubectl and OpenAI-compatible clients." />
      <Placeholder task="AUTH-10">Create, list and revoke your API tokens. A new token is shown once.</Placeholder>
    </>
  );
}
