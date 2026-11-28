import { Rocket } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Placeholder } from "@/components/Placeholder";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/useMe";
import { isOperatorOrAbove } from "@/lib/roles";

export function InferencePage() {
  const me = useMe();
  return (
    <>
      <PageHeader
        title="Inference"
        description="LLM inference endpoints with OpenAI-compatible URLs."
        actions={
          isOperatorOrAbove(me.data?.role) && (
            <Button disabled>
              <Rocket /> Deploy
            </Button>
          )
        }
      />
      <Placeholder task="T21">Endpoint list with cluster, runtime, model, phase and URL.</Placeholder>
    </>
  );
}
