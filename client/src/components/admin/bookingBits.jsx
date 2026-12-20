import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import { FaCopy, FaCheck, FaWhatsapp } from 'react-icons/fa6';
import { DURATION, EASE } from '../../lib/motion';

// Bits a Wafid booking is shown with, on the booking list and on a candidate's page

/** The candidate's name ("." = no given name on the passport: left out) */
export const nameOf = (b) => [b.firstName, b.lastName].filter((x) => x && x !== '.').join(' ') || '—';

// Wafid's payment link works for 10 minutes; not paid by then, it expires
export const LINK_LIFE = 10 * 60 * 1000;
export const leftOf = (b, now) => (b.linkedAt ? new Date(b.linkedAt).getTime() + LINK_LIFE - now : 0);
/** A link's state: 'complete' (a check found it paid), '' while its 10 minutes last, else 'expired' */
export const stateOf = (b, left) => (b.linkStatus === 'complete' ? 'complete' : left > 0 ? '' : 'expired');

/** The booking's details to paste (WhatsApp etc.): no Medical Center / Reference line when not known */
export const detailsOf = (b) =>
  [
    `Applicant: ${nameOf(b)}`,
    `Passport: ${b.passportNumber}`,
    b.linkCenter && `Medical Center: ${b.linkCenter}`,
    `Payment Link: ${b.payLink}`,
    b.reference && `Reference: ${b.reference}`,
  ]
    .filter(Boolean)
    .join('\n');

/** Copy a text: the icon turns to ✓ with "Copied!" above it for 1.5 seconds */
export function CopyButton({ text, label = 'Copy link', Icon = FaCopy, className = 'btn btn-ghost btn-xs' }) {
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1500);
      },
      () => window.prompt(`${label}:`, text)
    );
  return (
    <span className={`tooltip tooltip-top ${done ? 'tooltip-open tooltip-success' : ''}`} data-tip={done ? 'Copied!' : label}>
      <button type="button" className={`${className} ${done ? 'text-success' : ''}`} onClick={copy} aria-label={done ? 'Copied' : label}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={done ? 'ok' : 'copy'}
            className="inline-flex"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: DURATION.fast, ease: EASE }}
          >
            {done ? <FaCheck /> : <Icon />}
          </motion.span>
        </AnimatePresence>
      </button>
    </span>
  );
}

/** Send the booking's details on WhatsApp: opens WhatsApp with the message written, the person picks the chat */
export function WhatsAppButton({ b, className = 'btn btn-ghost btn-xs' }) {
  return (
    <span className="tooltip tooltip-top" data-tip="Send on WhatsApp">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(detailsOf(b))}`}
        target="_blank"
        rel="noopener noreferrer"
        className={`${className} text-[#128C7E] hover:text-[#075E54] dark:text-[#25D366] dark:hover:text-[#4be08a]`}
        aria-label="Send on WhatsApp"
      >
        <FaWhatsapp />
      </a>
    </span>
  );
}
