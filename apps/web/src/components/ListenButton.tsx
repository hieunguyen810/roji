"use client";

import { useState } from "react";
import { speakJapanese, stopSpeech } from "@/lib/speech";

interface ListenButtonProps {
  text: string;
  ariaLabel?: string;
}

export default function ListenButton({ text, ariaLabel = "Listen" }: ListenButtonProps) {
  const [isPlaying, setIsPlaying] = useState(false);

  const handleListen = () => {
    if (isPlaying) {
      stopSpeech();
      setIsPlaying(false);
      return;
    }

    setIsPlaying(true);
    speakJapanese(text, { onEnd: () => setIsPlaying(false) });
  };

  return (
    <button
      onClick={handleListen}
      className={`btn btn-icon flex-shrink-0 transition-colors ${
        isPlaying ? "bg-[rgb(var(--color-brand))] text-white" : ""
      }`}
      aria-label={ariaLabel}
      title={isPlaying ? "Stop" : "Listen"}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M8 1a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0V2a1 1 0 0 1 1-1zm0 10a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm3-5a1 1 0 0 0-1 1v2a3 3 0 1 1-6 0V7a1 1 0 0 0-2 0v2a5 5 0 0 0 10 0V7a1 1 0 0 0-1-1z" />
      </svg>
    </button>
  );
}
