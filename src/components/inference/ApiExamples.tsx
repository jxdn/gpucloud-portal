import { Link } from "react-router";
import { caDownloadPath } from "@/api/paths";
import { useSystemCA } from "@/api/queries";
import { CodeBlock } from "@/components/CodeBlock";
import { Loading } from "@/components/Spinner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { caFileName } from "@/lib/clusters";
import { curlExample, pythonExample, tokenEnvVar } from "@/lib/examples";

/**
 * ApiExamples shows copyable curl and Python (openai SDK) calls (doc 10 §13).
 * They read an API token from $HUB_TOKEN; the page never holds a token.
 * `model` is what the client sends: a hub endpoint's name, or an external
 * endpoint's upstream model ID.
 */
export function ApiExamples({ baseUrl, model }: { baseUrl: string; model: string }) {
  // GET /api/v1/system/ca answers 404 when the gateway's certificate is
  // publicly trusted; then no CA file is needed.
  const ca = useSystemCA(true);
  const opts = { baseUrl, model, caFile: ca.data ? caFileName : undefined };

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-sm">Call it from code</CardTitle>
        <CardDescription>
          Any OpenAI-compatible client works. Create an API token on the{" "}
          <Link to="/settings/tokens" className="text-primary hover:underline">
            API tokens
          </Link>{" "}
          page and export it first: <code className="font-mono text-xs">export {tokenEnvVar}=hub_pat_…</code>
          {ca.data && (
            <>
              {" "}
              This hub uses a private CA:{" "}
              <a href={caDownloadPath} download={caFileName} className="text-primary hover:underline">
                download it
              </a>{" "}
              as <code className="font-mono text-xs">{caFileName}</code> into the directory you run these from.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {ca.isPending ? (
          <Loading />
        ) : (
          <Tabs defaultValue="curl">
            <TabsList>
              <TabsTrigger value="curl">curl</TabsTrigger>
              <TabsTrigger value="python">Python</TabsTrigger>
            </TabsList>
            <TabsContent value="curl">
              <CodeBlock code={curlExample(opts)} label="curl example" />
            </TabsContent>
            <TabsContent value="python">
              <CodeBlock code={pythonExample(opts)} label="Python example" />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
