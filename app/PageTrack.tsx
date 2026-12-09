"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// 사이트 안에서 페이지를 옮길 때마다 기록 (첫 페이지는 서버에서 이미 기록)
export default function PageTrack() {
  const path = usePathname();
  const prev = useRef<string | null>(null);
  useEffect(() => {
    if (prev.current !== null && prev.current !== path) {
      const body = JSON.stringify({ path: path + window.location.search, from: prev.current });
      try {
        navigator.sendBeacon?.("/api/pv", body) || fetch("/api/pv", { method: "POST", body, keepalive: true });
      } catch {}
    }
    prev.current = path;
  }, [path]);
  return null;
}
