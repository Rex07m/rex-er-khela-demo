import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

interface TextMorphProps {
  words: readonly string[];
  intervalMs?: number;
  className?: string;
  reducedMotion?: boolean;
}

interface MorphChar {
  id: string;
  char: string;
}

/**
 * Assigns stable IDs to characters shared between `prev` and `next` words
 * so shared letters glide smoothly into their new horizontal slot via FLIP!
 */
function buildMatchedChars(prev: MorphChar[], nextWord: string, gen: number): MorphChar[] {
  const pool = new Map<string, MorphChar[]>();
  for (const item of prev) {
    const key = item.char.toUpperCase();
    const list = pool.get(key) ?? [];
    list.push(item);
    pool.set(key, list);
  }

  const nextChars: MorphChar[] = [];
  for (let i = 0; i < nextWord.length; i++) {
    const ch = nextWord[i];
    const key = ch.toUpperCase();
    const list = pool.get(key);
    const reused = list && list.length > 0 ? list.shift() : undefined;
    if (reused) {
      nextChars.push({ id: reused.id, char: ch });
    } else {
      nextChars.push({ id: `tm-${gen}-${i}-${ch}`, char: ch });
    }
  }
  return nextChars;
}

/**
 * Letter-by-letter Text Morph with shared-character FLIP gliding.
 * Free, zero-dependency implementation styled to REX ER KHELA tokens.
 */
export function TextMorph({
  words,
  intervalMs = 3100,
  className = "",
  reducedMotion = false,
}: TextMorphProps) {
  const safeWords = useMemo(() => (words.length > 0 ? words : [""]), [words]);
  const [wordIndex, setWordIndex] = useState(0);
  const genRef = useRef(0);
  const spanRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());

  const [chars, setChars] = useState<MorphChar[]>(() =>
    Array.from(safeWords[0]).map((char, idx) => ({ id: `tm-0-${idx}-${char}`, char })),
  );

  // Advance morph word on interval (paused automatically if reducedMotion or single word)
  useEffect(() => {
    if (reducedMotion || safeWords.length <= 1) return;
    const id = window.setInterval(() => {
      // Snapshot current character bounding boxes right before changing word!
      const snap = new Map<string, DOMRect>();
      for (const [key, el] of spanRefs.current) {
        snap.set(key, el.getBoundingClientRect());
      }
      prevRectsRef.current = snap;

      setWordIndex((prevIdx) => {
        const nextIdx = (prevIdx + 1) % safeWords.length;
        genRef.current += 1;
        setChars((prevChars) => buildMatchedChars(prevChars, safeWords[nextIdx], genRef.current));
        return nextIdx;
      });
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [intervalMs, reducedMotion, safeWords]);

  // FLIP animation: glide shared characters from old X/Y to new X/Y, fade/rise new letters!
  useLayoutEffect(() => {
    if (reducedMotion) return;
    const prevRects = prevRectsRef.current;
    if (prevRects.size === 0) return;

    const anims: Animation[] = [];
    for (const item of chars) {
      const el = spanRefs.current.get(item.id);
      if (!el) continue;

      const oldRect = prevRects.get(item.id);
      if (oldRect) {
        const newRect = el.getBoundingClientRect();
        const dx = oldRect.left - newRect.left;
        const dy = oldRect.top - newRect.top;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          anims.push(
            el.animate(
              [
                { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)` },
                { transform: "translate3d(0, 0, 0)" },
              ],
              {
                duration: 560,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              },
            ),
          );
        }
      } else {
        anims.push(
          el.animate(
            [
              { opacity: 0, transform: "translate3d(0, 0.42em, 0) scale(0.84)", filter: "blur(5px)" },
              { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)", filter: "blur(0px)" },
            ],
            {
              duration: 520,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            },
          ),
        );
      }
    }

    prevRectsRef.current = new Map();
    return () => {
      for (const a of anims) a.cancel();
    };
  }, [chars, reducedMotion]);

  const currentWord = safeWords[wordIndex] ?? "";

  const wordGroups = useMemo(() => {
    const groups: MorphChar[][] = [];
    let current: MorphChar[] = [];
    for (const item of chars) {
      if (item.char === " ") {
        if (current.length > 0) {
          groups.push(current);
          current = [];
        }
      } else {
        current.push(item);
      }
    }
    if (current.length > 0) groups.push(current);
    return groups;
  }, [chars]);

  if (reducedMotion) {
    return <span className={`rex-text-morph ${className}`.trim()}>{currentWord}</span>;
  }

  return (
    <span className={`rex-text-morph ${className}`.trim()} aria-label={currentWord}>
      <span className="visually-hidden">{currentWord}</span>
      <span className="rex-text-morph-track" aria-hidden="true">
        {wordGroups.map((group, gIdx) => (
          <span key={`wg-${gIdx}`} className="rex-text-morph-word">
            {group.map((item) => (
              <span
                key={item.id}
                ref={(el) => {
                  if (el) spanRefs.current.set(item.id, el);
                  else spanRefs.current.delete(item.id);
                }}
                className="rex-text-morph-char"
              >
                {item.char}
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}
