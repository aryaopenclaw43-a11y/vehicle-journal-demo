"use client";

import { Component, type ReactNode, useEffect, useState } from "react";

import { Btn } from "@/components/kit/button";

export function useStagePreview() {
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (ready || timedOut) return;
    let timer: number | undefined;
    const sync = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => setTimedOut(true), 20_000);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [ready, timedOut]);

  function retry() {
    setReady(false);
    setTimedOut(false);
    setAttempt((number) => number + 1);
  }

  return { attempt, ready, timedOut, markReady: () => setReady(true), retry };
}

export function StagePreview({ picture, message, loading = false, onRetry, onExit }: {
  picture: string;
  message: string;
  loading?: boolean;
  onRetry?: () => void;
  onExit: () => void;
}) {
  return <div className="stage-preview absolute inset-0 z-10 grid content-end">
    <img src={picture} alt="" className="absolute inset-0 size-full object-cover" />
    <div className="relative flex flex-wrap items-center gap-2 bg-black/75 p-3 text-sm text-white">
      <p role="status" className="mr-auto">{message}</p>
      {onRetry && !loading && <Btn onClick={onRetry}>Retry 3D</Btn>}
      <Btn onClick={onExit}>Use picture view</Btn>
    </div>
  </div>;
}

export class SceneLoadBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}
