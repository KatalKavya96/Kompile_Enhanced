import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";
import { useIsDark } from "../../lib/theme";
import { prefersLessMotion } from "../../lib/milestoneEffects";
import "./landing.css";

const phone = window.matchMedia("(max-width: 639px)");
const onPhoneChange = (notify) => {
  phone.addEventListener("change", notify);
  return () => phone.removeEventListener("change", notify);
};

// Movement and data are the visitor's to spend: with either setting on, the
// still stays until they press play.
const startsStill = () => prefersLessMotion() || navigator.connection?.saveData === true;

// A silent recording of the site, made by scripts/record-landing.mjs. Shows a
// still first, downloads the video only once it is on screen, and stops when it
// isn't. Phones get a recording of the phone layout.
export default function SiteVideo({ name, label }) {
  const isDark = useIsDark();
  const isPhone = useSyncExternalStore(onPhoneChange, () => phone.matches);
  const video = useRef(null);
  const stopped = useRef(startsStill());
  const [playing, setPlaying] = useState(false);
  const file = `/assets/landingPage/${name}-${isDark ? "dark" : "light"}${isPhone ? "-phone" : ""}`;

  useEffect(() => {
    const el = video.current;
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
      else if (!stopped.current) el.play().catch(() => {}); // Refused, as in iPhone low power mode: the play button remains.
    }, { threshold: 0.35 });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [file]);

  const toggle = () => {
    stopped.current = playing;
    if (playing) video.current.pause();
    else video.current.play().catch(() => {});
  };

  const Icon = playing ? Pause : Play;
  return (
    <div className="landing-video relative mx-auto w-full max-sm:max-w-xs">
      <video
        key={file}
        ref={video}
        src={`${file}.mp4`}
        poster={`${file}.webp`}
        width={isPhone ? 624 : 1280}
        height={isPhone ? 1120 : 800}
        aria-label={label}
        muted
        loop
        playsInline
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEmptied={() => setPlaying(false)}
        className="h-auto w-full rounded-xl border border-border max-sm:rounded-3xl"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause the video" : "Play the video"}
        className="absolute bottom-3 right-3 flex size-11 cursor-pointer items-center justify-center rounded-full border border-border bg-card/85 text-foreground transition-colors hover:bg-accent"
      >
        <Icon size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
