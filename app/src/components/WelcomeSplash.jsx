import { useEffect, useState } from 'react';
import { animate, motion } from 'motion/react';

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

// Scramble the text with motion's animate() as the timeline driver.
function useScramble(target, { duration = 1.5, delay = 0.2 } = {}) {
  const [text, setText] = useState(target);

  useEffect(() => {
    setText(scrambled(target, 0));
    const controls = animate(0, 1, {
      duration,
      delay,
      ease: 'linear',
      onUpdate: (v) => setText(scrambled(target, v)),
      onComplete: () => setText(target),
    });
    return () => controls.stop();
  }, [target, duration, delay]);

  return text;
}

export default function WelcomeSplash({ username, onDone }) {
  const full = `Welcome ${username || 'user'}`;
  const text = useScramble(full);
  const [closing, setClosing] = useState(false);

  // Hand off from the pre-hydration static splash once React has painted.
  useEffect(() => {
    const t = setTimeout(() => {
      document.documentElement.classList.remove('boot-welcome');
    }, 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setClosing(true), 2600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const t = setTimeout(onDone, 320);
    return () => clearTimeout(t);
  }, [closing, onDone]);

  return (
    <motion.div
      className="welcome-screen"
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={() => setClosing(true)}
    >
      <motion.div
        className="welcome-window"
        initial={{ opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
      >
        <div className="welcome-titlebar">
          <span className="welcome-title-label">Welcome</span>
          <span className="welcome-title-buttons" aria-hidden="true">
            <span>_</span>
            <span>□</span>
            <span>✕</span>
          </span>
        </div>
        <div className="welcome-body">
          <div className="welcome-text">{text}</div>
          <div className="welcome-sub">NervyAI Books Manager</div>
          <div className="welcome-progress" aria-hidden="true">
            <motion.div
              className="welcome-progress-fill"
              initial={{ width: '8%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 2.4, ease: 'linear' }}
            />
          </div>
          <div className="welcome-actions">
            <button
              type="button"
              className="welcome-btn"
              onClick={(e) => { e.stopPropagation(); setClosing(true); }}
            >
              Continue
            </button>
          </div>
        </div>
      </motion.div>
      <div className="welcome-hint">Old-school desktop · click anywhere to continue</div>
    </motion.div>
  );
}
