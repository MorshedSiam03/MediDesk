import { METHOD } from '../../lib/coins';

/** A payment way's logo (see-through PNG); in dark mode on a small white patch, as its dark letters need it */
export default function PayLogo({ m, className = 'h-6', chip = 'dark:rounded-md dark:bg-white dark:px-1.5 dark:py-1' }) {
  const x = METHOD[m];
  if (!x) return null;
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${chip}`}>
      <img src={x.logo} alt={x.label} className={`${className} w-auto object-contain`} draggable="false" />
    </span>
  );
}
