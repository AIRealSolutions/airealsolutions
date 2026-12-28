"use client";

import { useEffect, useRef } from "react";

type Chapter = { label: string; start: number; time: string; text: string };

/** The main player, with chapter links. ?t=12 in the address starts at 12 seconds (Google's key moments use it). */
export default function WatchPlayer({ src, poster, title, chapters }: { src: string; poster: string; title: string; chapters: Chapter[] }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const t = Number(new URLSearchParams(window.location.search).get("t"));
    if (t > 0 && video.current) video.current.currentTime = t;
  }, []);

  const jump = (e: React.MouseEvent, start: number) => {
    const v = video.current;
    if (!v || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    v.currentTime = start;
    v.play().catch(() => {});
    v.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  return (
    <>
      <video ref={video} className="vid-player" src={src} poster={poster} width={1280} height={720} controls playsInline preload="metadata" aria-label={title} />
      <h2>In this video</h2>
      <ol className="vid-chapters">
        {chapters.map((c) => (
          <li key={c.start}>
            <a href={`?t=${c.start}`} onClick={(e) => jump(e, c.start)}><span>{c.time}</span><strong>{c.label}</strong></a>
            <p>{c.text}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
