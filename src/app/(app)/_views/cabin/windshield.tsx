"use client";

import { useId } from "react";

import styles from "./cabin-motion.module.css";
import { WINDSHIELD_PATH } from "./hotspots";

const rain = Array.from({ length: 42 }, (_, i) => {
  const x = 125 + (i * 171) % 1090;
  const y = 15 + (i * 113) % 295;
  return `M${x} ${y} l-6 ${12 + (i * 13) % 23}`;
}).join(" ");

export function Windshield({ width, height, daylight, scene, raining, snowEdge, frost, motion }: {
  width: number;
  height: number;
  daylight: number;
  scene: string | null;
  raining: boolean;
  snowEdge: boolean;
  frost: boolean;
  motion: boolean;
}) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 size-full">
      <defs>
        <clipPath id={`${id}-glass`}><path d={WINDSHIELD_PATH} /></clipPath>
        <linearGradient id={`${id}-tint`} x2="0" y2="1">
          <stop stopColor={daylight >= 0.5 ? "#9bd0ef" : "#10173c"} stopOpacity={0.22 - daylight * 0.12} />
          <stop offset="1" stopColor="#10173c" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-snow`} x2="0" y2="1">
          <stop stopColor="#f2f8ff" stopOpacity="0" />
          <stop offset="1" stopColor="#f2f8ff" stopOpacity="0.78" />
        </linearGradient>
        <radialGradient id={`${id}-frost`}>
          <stop stopColor="#d2e9ff" stopOpacity="0.65" />
          <stop offset="1" stopColor="#d2e9ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${id}-glass)`}>
        {scene ? <image href={scene} x="120" y="48" width="1120" height="263" preserveAspectRatio="xMidYMid slice" opacity="0.72" className={motion ? styles.roadDrift : undefined} /> : null}
        <rect x="120" y="50" width="1120" height="252" fill={`url(#${id}-tint)`} />
        {raining ? <path d={rain} stroke="#cce7ff" strokeWidth="2.2" strokeLinecap="round" opacity="0.6" className={motion ? styles.rain : undefined} /> : null}
        {snowEdge ? <path d="M180 301 V283 Q330 287 510 274 T830 281 T1145 272 V301 Z" fill={`url(#${id}-snow)`} /> : null}
        {frost ? (
          <g fill={`url(#${id}-frost)`}>
            <ellipse cx="154" cy="69" rx="186" ry="79" />
            <ellipse cx="1201" cy="66" rx="191" ry="79" />
            <ellipse cx="262" cy="296" rx="142" ry="49" />
            <ellipse cx="1070" cy="295" rx="142" ry="49" />
          </g>
        ) : null}
      </g>
    </svg>
  );
}
