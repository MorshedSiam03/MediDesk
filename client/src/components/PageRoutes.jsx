import { createContext, useContext, useRef } from 'react';
import { Routes, useLocation, useOutlet } from 'react-router-dom';
import { useIsPresent } from 'framer-motion';

/**
 * Page transitions: while a page fades out it must keep showing itself, not the page being opened.
 * PageOutlet (in Layout) holds on to the address its page was opened with once it starts leaving,
 * and PageRoutes (in App) shows the page for that address.
 */
const PageLocation = createContext(undefined);

export function PageOutlet() {
  const location = useLocation();
  const outlet = useOutlet();
  const present = useIsPresent();
  const held = useRef(location);
  if (present) held.current = location; // on screen: follow the address; leaving: keep the old one
  return <PageLocation.Provider value={held.current}>{outlet}</PageLocation.Provider>;
}

/** <Routes> that shows the page of its PageOutlet's address */
export function PageRoutes({ children }) {
  const location = useContext(PageLocation);
  return <Routes location={location}>{children}</Routes>;
}
