import { motion } from 'motion/react';

/**
 * Botón de puntos con morph. Siempre visible, en cualquier vista.
 */
export default function DotsMorphButton({ open, onClick, hidden }) {
  const variants = {
    idle: { scale: 1 },
    open: { scale: 1, rotate: 90 },
  };
  return (
    <motion.button
      type="button"
      className={`dots-button ${open ? 'is-open' : ''} ${hidden ? 'is-hidden' : ''}`}
      onClick={onClick}
      aria-label={open ? 'Close settings' : 'Open settings'}
      initial={false}
      animate={open ? 'open' : 'idle'}
      variants={variants}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
    >
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="dot"
          animate={
            open
              ? [
                  { x: 0, y: -7, scale: 0.9 },
                  { x: -6, y: 5, scale: 0.9 },
                  { x: 6, y: 5, scale: 0.9 },
                ][i]
              : { x: 0, y: 0, scale: 1 }
          }
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        />
      ))}
    </motion.button>
  );
}
