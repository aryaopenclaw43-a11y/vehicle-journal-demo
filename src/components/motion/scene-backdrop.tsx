"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";

import { readMotionOff, useMotionOff } from "@/lib/motion-pref";
import { clipSource } from "@/lib/clip-source";
import type { PhotoScene } from "@/lib/scenes";

const FADE_MS = 1200;

export function SceneBackdrop({ scene, phoneMotion }: { scene?: PhotoScene; phoneMotion: boolean }) {
  const [frame, setFrame] = useState<{ current?: PhotoScene; previous?: PhotoScene; fading: boolean }>({
    current: scene, fading: false,
  });
  if (frame.current?.id !== scene?.id) {
    setFrame({ current: scene, previous: frame.current, fading: true });
  }

  useEffect(() => {
    if (!frame.fading) return;
    const timer = window.setTimeout(() => setFrame({ current: frame.current, fading: false }), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [frame]);

  return (
    <>
      {frame.previous && (
        <SceneFrame key={frame.previous.id} scene={frame.previous} phoneMotion={false} stillOnly fade={scene ? "under" : "out"} />
      )}
      {scene && <SceneFrame key={`${scene.id}:${scene.video ?? ""}`} scene={scene} phoneMotion={phoneMotion} fade={frame.fading ? "in" : undefined} />}
    </>
  );
}

function SceneFrame({ scene, phoneMotion, stillOnly = false, fade }: {
  scene: PhotoScene; phoneMotion: boolean; stillOnly?: boolean; fade?: "in" | "out" | "under";
}) {
  const off = useMotionOff();
  const [videoSrc, setVideoSrc] = useState<string>();
  const [playingFrame, setPlayingFrame] = useState(false);
  const [stillFailed, setStillFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const activeSource = !off && !stillOnly && !videoFailed && !stillFailed ? videoSrc : undefined;

  useEffect(() => {
    if (!scene.video || stillOnly) return;
    const phone = window.matchMedia("(pointer: coarse), (width < 768px)");
    const wide = window.matchMedia("(width >= 1440px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const light = window.matchMedia("(prefers-color-scheme: light)");
    const html = document.documentElement;
    const update = () => {
      const theme = html.dataset.theme;
      const lightTheme = theme === "light" || (!theme && light.matches);
      const enabled = !lightTheme && !reduced.matches && !off && !readMotionOff() && (!phone.matches || phoneMotion);
      setVideoSrc(enabled ? clipSource(scene.video, phone.matches ? "phone" : wide.matches ? "wide" : "standard") : undefined);
    };
    const themeObserver = new MutationObserver(update);
    themeObserver.observe(html, { attributes: true, attributeFilter: ["data-theme"] });
    const queries = [phone, wide, reduced, light];
    for (const query of queries) query.addEventListener("change", update);
    update();
    return () => {
      themeObserver.disconnect();
      for (const query of queries) query.removeEventListener("change", update);
    };
  }, [off, phoneMotion, scene.video, stillOnly]);

  useEffect(() => {
    const media = video.current;
    if (!activeSource || !media) return;
    media.playbackRate = 0.7;
    const sync = () => {
      if (document.visibilityState === "visible") void media.play().catch(() => setPlayingFrame(false));
      else media.pause();
    };
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      document.removeEventListener("visibilitychange", sync);
      media.pause();
    };
  }, [activeSource]);

  if (stillFailed) return null;
  const { still, portrait } = scene;
  return (
    <div
      className="scene-backdrop"
      aria-hidden="true"
      data-scene-fade={fade}
      style={{
        "--scene-focus": scene.focus,
        "--scene-scrim": scene.scrim,
        "--scene-portrait": portrait ? `url("${portrait.small}")` : undefined,
      } as CSSProperties}
    >
      <picture className="scene-picture">
        {portrait && (
          <source
            media="(pointer: coarse), (width < 768px)"
            srcSet={`${portrait.small} ${portrait.smallWidth}w, ${portrait.large} ${portrait.largeWidth}w`}
            sizes="100vw"
          />
        )}
        {/* A same-origin, pre-sized WebP is ready on the server's first paint. */}
        {/* biome-ignore lint/performance/noImgElement: native picture selects the portrait crop */}
        <img
          src={still.large}
          srcSet={`${still.small} ${still.smallWidth}w, ${still.large} ${still.largeWidth}w`}
          sizes="100vw"
          alt=""
          fetchPriority="high"
          onError={() => setStillFailed(true)}
        />
      </picture>
      {activeSource && (
        <video
          className="scene-video"
          data-playing={playingFrame}
          ref={video}
          key={activeSource}
          src={activeSource}
          onLoadStart={() => setPlayingFrame(false)}
          muted
          loop
          playsInline
          preload="metadata"
          onPlaying={() => setPlayingFrame(true)}
          onError={() => setVideoFailed(true)}
        />
      )}
      <div className="scene-scrim" />
    </div>
  );
}
