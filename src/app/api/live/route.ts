import { getLive, snapshot } from "@/server/live";

export const dynamic = "force-dynamic";
const MAX_STREAMS = 16;
const MAX_QUEUED_EVENTS = 32;
let activeStreams = 0;

// Server-Sent Events: one "snapshot" on connect, then an "update" per changed value.
export async function GET(req: Request) {
  if (activeStreams >= MAX_STREAMS) {
    return new Response("Too many live connections", { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "5" } });
  }
  if (req.signal.aborted) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const live = getLive();
  const enc = new TextEncoder();
  let cleanup = () => { /* The stream may close before listeners attach. */ };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      activeStreams++;
      let closed = false;
      const stop = () => {
        cleanup();
        controller.close();
      };
      const send = (chunk: string) => {
        if (closed) return;
        if ((controller.desiredSize ?? 0) <= -MAX_QUEUED_EVENTS) {
          cleanup();
          controller.error(new Error("Live client fell behind"));
          return;
        }
        try {
          controller.enqueue(enc.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const event = (name: string, data: unknown) => send(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);

      const onUpdate = (u: unknown) => event("update", u);
      const onStatus = (s: unknown) => event("status", s);
      live.events.on("update", onUpdate);
      live.events.on("status", onStatus);
      const heartbeat = setInterval(() => send(": keep-alive\n\n"), 25_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        activeStreams--;
        live.events.off("update", onUpdate);
        live.events.off("status", onStatus);
        clearInterval(heartbeat);
        req.signal.removeEventListener("abort", stop);
      };
      req.signal.addEventListener("abort", stop, { once: true });
      event("snapshot", snapshot());
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
