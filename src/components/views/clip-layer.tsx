"use client";

import { type CSSProperties, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";
import { clipSource } from "@/lib/clip-source";
import { useMotionAllowed } from "@/lib/motion-pref";

export type ClipPlayback = "loop" | "once" | "fade-loop";

type ClipLayerProps = {
  poster: string;
  smallPoster?: string;
  alt: string;
  clip?: string;
  run?: string;
  playback?: ClipPlayback;
  onEnded?: () => void;
  className?: string;
  style?: CSSProperties;
  sizes?: string;
  fit?: "cover" | "contain";
  onPosterLoad?: () => void;
  onPosterError?: () => void;
};

const PHONE = "(max-width: 767px)";
const WIDE = "(min-width: 1440px)";
const FADE_MS = 300;
const clipWidth = () => {
  if (window.matchMedia(PHONE).matches) return "phone";
  return window.matchMedia(WIDE).matches ? "wide" : "standard";
};
function subscribeWidth(update: () => void) {
  const phone = window.matchMedia(PHONE);
  const wide = window.matchMedia(WIDE);
  phone.addEventListener("change", update);
  wide.addEventListener("change", update);
  return () => {
    phone.removeEventListener("change", update);
    wide.removeEventListener("change", update);
  };
}

function VisibleVideo({ src, poster, playback, fit, onEnded }: { src: string; poster: string; playback: ClipPlayback; fit: string; onEnded?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false);
  const fadeTimer = useRef<number | undefined>(undefined);
  const [showFrame, setShowFrame] = useState(false);

  function finish() {
    if (stopped.current) return;
    stopped.current = true;
    setShowFrame(false);
    fadeTimer.current = window.setTimeout(() => onEnded?.(), FADE_MS);
  }

  const playbackFailed = useEffectEvent(() => finish());

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let visible = false;
    let disposed = false;
    const sync = () => {
      if (visible && document.visibilityState === "visible" && !stopped.current) {
        // A browser may block autoplay. The still remains visible until playback starts.
        void video.play().catch((error: DOMException) => {
          if (!disposed && error.name !== "AbortError") playbackFailed();
        });
      } else {
        video.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio > 0;
      sync();
    }, { threshold: 0.01 });
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      video.pause();
      window.clearTimeout(fadeTimer.current);
    };
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop={playback !== "once"}
      playsInline
      preload="none"
      inert
      onPlaying={() => setShowFrame(true)}
      onError={finish}
      onEnded={finish}
      onTimeUpdate={playback === "fade-loop" ? ({ currentTarget: video }) => {
        setShowFrame(video.duration - video.currentTime > 0.55);
      } : undefined}
      className={cn("pointer-events-none absolute inset-0 size-full transition-opacity duration-300", fit, !showFrame && "opacity-0")}
    />
  );
}

export function ClipLayer({ poster, smallPoster, alt, clip, run, playback = "loop", onEnded, className, style, sizes = "(max-width: 768px) 100vw, 1152px", fit = "cover", onPosterLoad, onPosterError }: ClipLayerProps) {
  const motion = useMotionAllowed();
  const width = useSyncExternalStore(subscribeWidth, clipWidth, () => "standard" as const);
  const src = clipSource(clip, width);
  const objectFit = fit === "contain" ? "object-contain" : "object-cover";
  return (
    <div className={cn("pointer-events-none absolute inset-0", className)} style={style}>
      {/* biome-ignore lint/performance/noImgElement: local responsive still */}
      <img src={poster} srcSet={smallPoster ? `${smallPoster} 720w, ${poster} 1344w` : undefined} sizes={sizes} alt={alt} onLoad={onPosterLoad} onError={onPosterError} className={cn("absolute inset-0 size-full", objectFit)} />
      {motion && src ? <VisibleVideo key={`${src}:${run ?? ""}`} src={src} poster={width === "phone" && smallPoster ? smallPoster : poster} playback={playback} fit={objectFit} onEnded={onEnded} /> : null}
    </div>
  );
}
