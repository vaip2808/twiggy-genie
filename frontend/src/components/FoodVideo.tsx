import { useRef, useState } from "react";

import still from "../assets/login.webp";
import video from "../assets/login.mp4";
import { wantsLessMotion } from "../motion";

/** Food being cooked, without sound. It waits for the button if movement or data is a concern. */
export function FoodVideo() {
  const player = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [starts] = useState(() => {
    const { connection } = navigator as { connection?: { saveData?: boolean } };
    return !wantsLessMotion() && !connection?.saveData;
  });

  function toggle() {
    if (playing) player.current?.pause();
    else player.current?.play().catch(() => {}); // the still picture stays
  }

  return (
    <div className="auth-video">
      <video
        ref={player}
        src={video}
        poster={still}
        autoPlay={starts}
        preload={starts ? "auto" : "none"}
        muted
        loop
        playsInline
        aria-hidden="true"
        tabIndex={-1}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button type="button" onClick={toggle}>
        {playing ? "Pause video" : "Play video"}
      </button>
    </div>
  );
}
