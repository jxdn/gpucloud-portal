import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Eraser, Send, Square } from "lucide-react";
import { endpointChatPath } from "@/api/paths";
import { PhaseReady } from "@/api/types";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ChatError, streamChat, type ChatMessage } from "@/lib/chat";
import { cn } from "@/lib/utils";
import type { AnyEndpoint } from "@/lib/inference";

interface Turn extends ChatMessage {
  /** Set on the assistant turn that was stopped or failed. */
  note?: string;
}

function chatErrorText(err: unknown): string {
  if (err instanceof ChatError && err.status === 401) {
    return "Your session has expired. Reload the page and sign in again.";
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "The request failed.";
}

/**
 * TryIt is a chat box for a Ready endpoint (spec 09 §11.2): it POSTs
 * {url}/chat/completions with stream: true on the portal's own origin,
 * authenticated by the session cookie (doc 10 §13), and shows tokens as they
 * arrive. Stop aborts the request.
 */
export function TryIt({ endpoint }: { endpoint: AnyEndpoint }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string>();
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const ready = endpoint.phase === PhaseReady;

  // Abort a running request when the page goes away.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Follow the answer as it grows.
  useEffect(() => {
    const el = logRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [turns]);

  function updateLast(f: (t: Turn) => Turn) {
    setTurns((ts) => (ts.length === 0 ? ts : [...ts.slice(0, -1), f(ts[ts.length - 1])]));
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!ready || streaming || text === "") {
      return;
    }
    const history: ChatMessage[] = [
      ...turns.filter((t) => t.content !== "").map(({ role, content }) => ({ role, content })),
      { role: "user", content: text },
    ];
    setTurns((ts) => [...ts, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setInput("");
    setError(undefined);
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await streamChat({
        path: endpointChatPath(endpoint.id),
        model: endpoint.name,
        messages: history,
        signal: ctrl.signal,
        onToken: (tok) => updateLast((t) => ({ ...t, content: t.content + tok })),
      });
      if (res.finishReason === "length") {
        updateLast((t) => ({ ...t, note: "cut off: the model reached its token limit" }));
      }
    } catch (err) {
      if (ctrl.signal.aborted) {
        updateLast((t) => ({ ...t, note: "stopped" }));
      } else {
        updateLast((t) => ({ ...t, note: "failed" }));
        setError(chatErrorText(err));
      }
    } finally {
      if (abortRef.current === ctrl) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-sm">Try it</CardTitle>
        <CardDescription>
          {ready
            ? "Chat with the model from your browser. Messages go through the hub with your session; nothing is stored."
            : `Available once the endpoint is Ready (it is ${endpoint.phase} now).`}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-label="Conversation"
          className="grid max-h-96 min-h-32 content-start gap-3 overflow-y-auto rounded-md border bg-muted/30 p-3"
        >
          {turns.length === 0 ? (
            <p className="self-center text-center text-sm text-muted-foreground">
              {ready ? "Send a message to start." : "The chat is disabled until the endpoint is Ready."}
            </p>
          ) : (
            turns.map((t, i) => (
              <TurnBubble key={i} turn={t} live={streaming && i === turns.length - 1} />
            ))
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <form onSubmit={send} className="flex items-end gap-2">
          <Textarea
            aria-label="Message"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={ready ? "Ask something… (Enter to send, Shift+Enter for a new line)" : "Not ready yet"}
            rows={2}
            disabled={!ready}
            className="min-h-10 flex-1 resize-y"
          />
          <div className="flex flex-col gap-2">
            {streaming ? (
              <Button type="button" variant="outline" onClick={() => abortRef.current?.abort()}>
                <Square /> Stop
              </Button>
            ) : (
              <Button type="submit" disabled={!ready || input.trim() === ""}>
                <Send /> Send
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setTurns([]);
                setError(undefined);
              }}
              disabled={streaming || turns.length === 0}
            >
              <Eraser /> Clear
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function TurnBubble({ turn, live }: { turn: Turn; live: boolean }) {
  const user = turn.role === "user";
  return (
    <div className={cn("flex", user ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap break-words",
          user ? "bg-primary text-primary-foreground" : "border bg-card",
        )}
      >
        {turn.content}
        {live && turn.content === "" && <Spinner className="inline text-muted-foreground" />}
        {live && turn.content !== "" && <span aria-hidden className="ml-0.5 inline-block animate-pulse">▍</span>}
        {turn.note && <span className="mt-1 block text-xs text-muted-foreground italic">({turn.note})</span>}
      </div>
    </div>
  );
}
