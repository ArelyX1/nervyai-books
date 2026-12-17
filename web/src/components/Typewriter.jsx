import { useEffect, useState } from 'react'
import { motion } from 'motion/react'

/**
 * Natural typewriter that types, holds, deletes and moves to the next phrase.
 * The caret is animated with Motion.
 */
export default function Typewriter({
  phrases,
  typingSpeed = 55,
  deletingSpeed = 26,
  holdMs = 1800,
}) {
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [text, setText] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!phrases.length) return undefined
    const phrase = phrases[phraseIndex % phrases.length]
    let delay = deleting ? deletingSpeed : typingSpeed

    if (!deleting && text === phrase) delay = holdMs
    if (deleting && text === '') delay = 420

    const timer = setTimeout(() => {
      if (!deleting && text === phrase) {
        setDeleting(true)
        return
      }
      if (deleting && text === '') {
        setDeleting(false)
        setPhraseIndex((index) => (index + 1) % phrases.length)
        return
      }
      setText(
        deleting
          ? phrase.slice(0, Math.max(0, text.length - 1))
          : phrase.slice(0, text.length + 1),
      )
    }, delay)

    return () => clearTimeout(timer)
  }, [text, deleting, phraseIndex, phrases, typingSpeed, deletingSpeed, holdMs])

  return (
    <span className="typewriter" aria-live="polite">
      <span>{text}</span>
      <motion.span
        className="typewriter-cursor"
        aria-hidden="true"
        animate={{ opacity: [1, 0, 1] }}
        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
      >
        |
      </motion.span>
    </span>
  )
}
