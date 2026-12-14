import { useEffect } from 'react';
import { motion } from 'motion/react';
import ScrambleText from './ScrambleText.jsx';

export default function Welcome({ username, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2200);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <motion.div
      className="welcome"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, filter: 'blur(12px)' }}
      transition={{ duration: 0.5 }}
      onClick={onDone}
    >
      <div className="welcome-glow" />
      <motion.h1
        className="welcome-title"
        initial={{ letterSpacing: '0.2em', opacity: 0.6 }}
        animate={{ letterSpacing: '0.02em', opacity: 1 }}
        transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <ScrambleText text={`Welcome, ${username || 'reader'}`} duration={1.5} delay={0.15} />
      </motion.h1>
      <motion.p
        className="welcome-sub"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7, duration: 0.6 }}
      >
        Opening your library
      </motion.p>
    </motion.div>
  );
}
