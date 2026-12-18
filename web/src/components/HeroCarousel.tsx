import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

export type Slide = {
  src: string;
  alt: string;
  label: string;
  cropIndex?: number;
};

const AUTOPLAY_MS = 5200;
const SWIPE_THRESHOLD = 42;

type Props = {
  slides: Slide[];
  ariaLabel: string;
};

export function HeroCarousel({ slides, ariaLabel }: Props) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [motionReduced, setMotionReduced] = useState(false);
  const pointerStart = useRef<number | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMotionReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const go = useCallback(
    (step: number) => setIndex((current) => (current + step + slides.length) % slides.length),
    [slides.length],
  );

  const autoplay = !paused && !motionReduced && slides.length > 1;

  useEffect(() => {
    if (!autoplay) return;
    const id = window.setInterval(() => go(1), AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [autoplay, go]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    }
  };

  const onPointerDown = (event: React.PointerEvent) => {
    pointerStart.current = event.clientX;
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (start === null) return;
    const delta = event.clientX - start;
    if (Math.abs(delta) > SWIPE_THRESHOLD) go(delta < 0 ? 1 : -1);
  };

  return (
    <div
      className="group/carousel relative overflow-hidden rounded-[2rem] bg-[#f2fdfb] shadow-float"
      role="group"
      aria-roledescription="carrousel"
      aria-label={ariaLabel}
      aria-live={autoplay ? "off" : "polite"}
      tabIndex={0}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (pointerStart.current = null)}
    >
      <div className="relative aspect-square overflow-hidden">
        {slides.map((slide, position) => {
          const active = position === index;
          const crop = slide.cropIndex ?? position;
          const column = crop % 3;
          const row = Math.floor(crop / 3);
          return (
            <figure
              key={`${slide.src}-${position}`}
              aria-hidden={!active}
              className={`absolute inset-0 transition-[opacity,transform] duration-700 ease-out ${
                active ? "scale-100 opacity-100" : "pointer-events-none scale-[1.04] opacity-0"
              } motion-reduce:transition-none`}
            >
              <img
                src={slide.src}
                alt={slide.alt}
                width={864}
                height={576}
                loading={position === 0 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
                style={{ transform: `translate(-${column * 33.333333}%, -${row * 50}%)` }}
                className="absolute left-0 top-0 h-[200%] w-[300%] max-w-none select-none object-fill"
              />
              <figcaption className="pointer-events-none absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/92 px-3.5 py-2 text-xs font-semibold text-teal-900 shadow-card backdrop-blur-sm sm:text-sm">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" aria-hidden="true" />
                  {slide.label}
                </span>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {slides.length > 1 && (
        <>
          <div className="pointer-events-none absolute inset-y-0 left-0 right-0 flex items-center justify-between px-2 sm:px-3">
            <button
              type="button"
              onClick={() => go(-1)}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-teal-800 opacity-0 shadow-card backdrop-blur transition duration-300 hover:bg-white hover:text-teal-900 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 group-hover/carousel:opacity-100 [@media(hover:none)]:opacity-100 motion-reduce:transition-none"
              aria-label="Image précédente"
            >
              <Icon name="chevron" size={18} className="rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-teal-800 opacity-0 shadow-card backdrop-blur transition duration-300 hover:bg-white hover:text-teal-900 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 group-hover/carousel:opacity-100 [@media(hover:none)]:opacity-100 motion-reduce:transition-none"
              aria-label="Image suivante"
            >
              <Icon name="chevron" size={18} />
            </button>
          </div>

          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-end sm:inset-x-4 sm:bottom-4">
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-white/92 px-2.5 py-2 shadow-card backdrop-blur-sm">
              {slides.map((slide, position) => {
                const active = position === index;
                return (
                  <button
                    key={slide.src}
                    type="button"
                    onClick={() => setIndex(position)}
                    aria-label={`Afficher : ${slide.label}`}
                    aria-current={active}
                    className={`h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                      active
                        ? "w-6 bg-teal-700"
                        : "w-1.5 bg-teal-700/30 hover:bg-teal-700/60"
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
