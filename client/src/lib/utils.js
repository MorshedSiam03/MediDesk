import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names; a later Tailwind class wins over an earlier one of the same kind (shadcn/ui) */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
