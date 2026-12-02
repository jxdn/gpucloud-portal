import { Link } from "react-router";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { useHomePath } from "@/hooks/useArea";

export function NotFoundPage() {
  const home = useHomePath();
  return (
    <>
      <PageHeader title="Page not found" description="There is nothing at this address." />
      <Button asChild variant="outline">
        <Link to={home}>Go to start</Link>
      </Button>
    </>
  );
}
