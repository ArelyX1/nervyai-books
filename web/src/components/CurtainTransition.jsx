import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

const COLS = 6;
const ROWS = 4;

/**
 * Transición tipo cortina de píxeles: la pantalla se cubre con cuadrados
 * grandes de arriba a abajo, se cambia la vista y la cortina se abre.
 */
export default function CurtainTransition({ onReveal, onDone }) {
  const [phase, setPhase] = useState('in');
  const revealRef = useRef(onReveal);
  const doneRef = useRef(onDone);
  revealRef.current = onReveal;
  doneRef.current = onDone;

  useEffect(() => {
    // Primero cambia la vista (debajo de la cortina cerrada) y después se abre.
    const t1 = setTimeout(() => revealRef.current?.(), 760);
    const t2 = setTimeout(() => setPhase('out'), 900);
    const t3 = setTimeout(() => doneRef.current?.(), 1620);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <div className="curtain" aria-hidden="true">
      {Array.from({ length: ROWS * COLS }).map((_, i) => {
        const row = Math.floor(i / COLS);
        const col = i % COLS;
        const delay =
          phase === 'in'
            ? row * 0.085 + col * 0.015
            : row * 0.06 + col * 0.01;
        return (
          <motion.span
            key={i}
            className="curtain-cell"
            initial={{ scale: 0, opacity: 0 }}
            animate={phase === 'in' ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
            transition={{ delay, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          />
        );
      })}
    </div>
  );
}
