import { useEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';

const GLYPHS = '!<>-_\\/[]{}—=+*^?#________';

function scrambled(target, progress) {
  const revealed = Math.floor(target.length * progress);
  return target
    .split('')
    .map((ch, i) => {
      if (i < revealed || ch === ' ') return ch;
      return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    })
    .join('');
}

/**
 * Texto con efecto scramble conducido por motion.animate().
 */
export default function ScrambleText({
  text,
  duration = 1.2,
  delay = 0,
  className,
  style,
  onComplete,
}) {
  const [shown, setShown] = useState(() => scrambled(text, 0));
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  useEffect(() => {
    setShown(scrambled(text, 0));
    const controls = animate(0, 1, {
      duration,
      delay,
      ease: 'linear',
      onUpdate: (v) => setShown(scrambled(text, v)),
      onComplete: () => {
        setShown(text);
        completeRef.current?.();
      },
    });
    return () => controls.stop();
  }, [text, duration, delay]);

  return (
    <span className={className} style={style} aria-label={text}>
      {shown}
    </span>
  );
}
