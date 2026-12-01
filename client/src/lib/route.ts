import { useEffect, useState } from 'react';

export type Route = 'explore' | 'echoes' | 'replay' | 'universe';
const ROUTES: Route[] = ['explore', 'echoes', 'replay', 'universe'];

const read = (): Route => {
  const r = location.hash.replace(/^#\/?/, '') as Route;
  return ROUTES.includes(r) ? r : 'explore';
};

export function navigate(r: Route) {
  if (read() !== r) location.hash = '/' + r;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
