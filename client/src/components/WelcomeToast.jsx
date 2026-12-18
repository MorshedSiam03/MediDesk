import toast from 'react-hot-toast';
import { FaCircleCheck, FaXmark } from 'react-icons/fa6';

const TIME = 3500;

/**
 * "Welcome, …" after logging in: comes in from the right with a bar that runs down until it closes
 * itself, and leaves to the right (also when closed with ✕). Pointing at it pauses it.
 */
export function welcomeToast(name) {
  return toast.custom(
    (t) => (
      <div
        role="status"
        className={`toast-card pointer-events-auto relative flex w-80 max-w-[calc(100vw-2rem)] items-center gap-3 overflow-hidden rounded-2xl border border-base-300 bg-base-100 py-3 pl-4 pr-2 text-sm text-base-content shadow-lg ${t.visible ? 'toast-in' : 'toast-out'}`}
      >
        <FaCircleCheck className="size-5 shrink-0 text-success" />
        <p className="min-w-0 flex-1 truncate font-medium">Welcome, {name}</p>
        <button type="button" className="btn btn-ghost btn-xs btn-square text-base-content/50" onClick={() => toast.dismiss(t.id)} aria-label="Close">
          <FaXmark />
        </button>
        <span aria-hidden="true" className="toast-bar absolute inset-x-0 bottom-0 h-1 bg-success/70" style={{ '--toast-time': `${TIME}ms` }} />
      </div>
    ),
    { duration: TIME }
  );
}
