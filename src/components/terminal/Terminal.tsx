// The browser terminal: xterm.js on a WebSocket to the hub. The cluster web
// shell (spec 09 §10, §11.2) and GPU pod exec (spec 13 §5.5) speak the same
// frames: binary stdin/stdout, JSON resize, a ready frame. Loaded lazily by
// ClusterTerminalTab and PodTerminalTab, so xterm stays out of the main bundle.
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal as XTerm } from "@xterm/xterm";
import { Plug, RotateCw, Unplug } from "lucide-react";
import { APIError, apiFetch } from "@/api/client";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { closeInfo, encodeResize, parseControl, probeInfo, wsURL, type CloseInfo, type ShellTarget } from "@/lib/shell";
import { cn } from "@/lib/utils";

type ShellState =
  | { kind: "idle"; info: CloseInfo }
  | { kind: "connecting" }
  | { kind: "connected"; name: string }
  | { kind: "closed"; info: CloseInfo };

// The browser hides why a WebSocket upgrade failed, so ask the hub with a
// plain GET: it answers with the same checks and a JSON error. A 401 here
// also sends the user to the login page, through the API client's hook.
async function probe(path: string, target: ShellTarget): Promise<CloseInfo> {
  const title = target === "pod" ? "Could not open the terminal" : "Could not open the shell";
  try {
    await apiFetch<unknown>(path);
  } catch (err) {
    if (err instanceof APIError) {
      return probeInfo(err.status, err.code, err.message, target);
    }
    return { title, detail: "Could not reach the hub." };
  }
  return { title, detail: "The hub refused the WebSocket." };
}

const theme = {
  background: "#0b1120",
  foreground: "#e2e8f0",
  cursor: "#e2e8f0",
  selectionBackground: "#334155",
};

export interface TerminalProps {
  /** Same-origin WebSocket path, e.g. /api/v1/clusters/{id}/shell or /api/v1/pods/{id}/exec. */
  path: string;
  /** Picks the wording of errors. */
  target: ShellTarget;
  /** False while a session can't start (agent disconnected): shows idleInfo and a disabled Connect. */
  canConnect: boolean;
  idleInfo: CloseInfo;
  /** The terminal's accessible name, e.g. "Cluster terminal". */
  label: string;
  /** Text under the terminal. */
  footer?: ReactNode;
}

export default function Terminal({ path, target, canConnect, idleInfo, label, footer }: TerminalProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  // attempt > 0 opens a connection; bumping it reconnects.
  const [attempt, setAttempt] = useState(canConnect ? 1 : 0);
  const [state, setState] = useState<ShellState>(
    canConnect ? { kind: "connecting" } : { kind: "idle", info: idleInfo },
  );

  // The terminal itself lives as long as the tab: reconnecting keeps the scrollback.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const term = new XTerm({
      cursorBlink: true,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
      fontSize: 13,
      scrollback: 5000,
      theme,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);

    const encoder = new TextEncoder();
    const send = (data: string | Uint8Array<ArrayBuffer>) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    };
    // Keystrokes and pastes go as binary frames, resizes as JSON text frames.
    const subs = [
      term.onData((d) => send(encoder.encode(d))),
      // onBinary carries raw bytes (some mouse reports) as a latin1 string.
      term.onBinary((d) => send(Uint8Array.from(d, (c) => c.charCodeAt(0) & 0xff))),
      term.onResize(({ cols, rows }) => send(encodeResize(cols, rows))),
    ];

    // Refit when the container changes size. A hidden tab has no size, and
    // fitting then would shrink the terminal to nothing.
    let frame = 0;
    const refit = () => {
      if (host.clientWidth > 0 && host.clientHeight > 0) {
        fit.fit();
      }
    };
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    });
    observer.observe(host);
    refit();
    termRef.current = term;

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      subs.forEach((s) => s.dispose());
      term.dispose();
      termRef.current = null;
    };
  }, []);

  // One WebSocket per attempt.
  useEffect(() => {
    const term = termRef.current;
    if (attempt === 0 || !term) {
      return;
    }
    let ready = false;
    let disposed = false;
    const ws = new WebSocket(wsURL(window.location, path));
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    ws.onmessage = (ev: MessageEvent<string | ArrayBuffer>) => {
      if (typeof ev.data === "string") {
        const msg = parseControl(ev.data);
        if (msg?.type === "ready") {
          ready = true;
          setState({ kind: "connected", name: msg.name });
          ws.send(encodeResize(term.cols, term.rows));
          term.focus();
        }
        return;
      }
      term.write(new Uint8Array(ev.data));
    };
    ws.onclose = (ev) => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (disposed) {
        return;
      }
      const info = closeInfo(ev.code, ev.reason, ready, target);
      setState({ kind: "closed", info });
      if (info.probe) {
        void probe(path, target).then((why) => {
          if (!disposed) {
            setState({ kind: "closed", info: why });
          }
        });
      }
    };

    return () => {
      disposed = true;
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      ws.onmessage = null;
      ws.onclose = null;
      // 1000 tells the hub the browser left; it then ends the shell.
      ws.close(1000);
    };
  }, [attempt, path, target]);

  function connect() {
    if (attempt > 0) {
      termRef.current?.write("\r\n\x1b[2m--- reconnecting ---\x1b[0m\r\n");
    }
    setState({ kind: "connecting" });
    setAttempt((n) => n + 1);
  }

  function disconnect() {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      ws.onclose = null;
      ws.close(1000);
    }
    setState({ kind: "closed", info: { title: "Disconnected", detail: "You ended the session." } });
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusLine state={state} />
        {state.kind === "connected" ? (
          <Button variant="outline" size="sm" onClick={disconnect}>
            <Unplug /> Disconnect
          </Button>
        ) : state.kind !== "connecting" ? (
          <Button
            size="sm"
            onClick={connect}
            disabled={!canConnect}
            title={canConnect ? undefined : idleInfo.title}
          >
            {attempt === 0 ? <Plug /> : <RotateCw />}
            {attempt === 0 ? "Connect" : "Reconnect"}
          </Button>
        ) : null}
      </div>
      <div className="rounded-lg border bg-[#0b1120] p-2 shadow-xs">
        <div
          ref={hostRef}
          className={cn("h-[min(70vh,640px)] min-h-80 w-full", state.kind === "closed" && "opacity-70")}
          aria-label={label}
        />
      </div>
      {footer && <p className="text-xs text-muted-foreground">{footer}</p>}
    </div>
  );
}

function StatusLine({ state }: { state: ShellState }) {
  switch (state.kind) {
    case "connecting":
      return (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Spinner /> Connecting…
        </p>
      );
    case "connected":
      return (
        <p className="flex items-center gap-2 text-sm" role="status">
          <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
          Connected{state.name && <> to <span className="font-mono">{state.name}</span></>}
        </p>
      );
    case "idle":
    case "closed":
      return (
        <div className="flex min-w-0 items-start gap-2 text-sm" role="status">
          <span
            className={cn("mt-1.5 size-2 shrink-0 rounded-full", state.kind === "idle" ? "bg-slate-400" : "bg-red-500")}
            aria-hidden
          />
          <p className="min-w-0">
            <span className="font-medium">{state.info.title}</span>
            {state.info.detail && <span className="text-muted-foreground">: {state.info.detail}</span>}
          </p>
        </div>
      );
  }
}
