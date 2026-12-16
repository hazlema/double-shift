const drawings={
  audio:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>',
  full:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  exit:'<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  play:'<path d="M5 3 21 12 5 21z" fill="currentColor"/>',
  back:'<path d="m11 5-7 7 7 7M4 12h16"/>',
  next:'<path d="m13 5 7 7-7 7M20 12H4"/>',
  book:'<path d="M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1zM12 6v14"/>',
  sun:'<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>'+Array.from({length:8},(_,i)=>'<path d="m12 0 2 4.5h-4z" transform="rotate('+45*i+' 12 12)" fill="currentColor" stroke="none"/>').join(''),
  moon:'<path d="M20.9 15.2A9.7 9.7 0 0 1 9 3a9.65 9.65 0 1 0 11.9 12.2" fill="currentColor"/>',
  shield:'<path d="m12 2 8.5 3v6.5Q20 18 12 22q-8-4-8.5-10.5V5z"/><path d="m12 6 5 2v3q0 3.5-5 7z" fill="currentColor" stroke="none"/>',
  drive:'<path d="m3 5 7 7-7 7M12 5l7 7-7 7" stroke-width="3.5"/>',
  check:'<path d="m4 12 5 5L20 6" stroke-width="3"/>',
  pay:'<path d="m6 3-4 6v7l5 5h10l5-5V9l-4-6zM10 8h5m-6 4h6m-5 4h5"/>',
  hp:'<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="currentColor" stroke="none"/>',
  map:'<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
  turret:'<path d="M3 21h18l-3-5H6zM9 16v-3h6v3M5 13V6l3-3h6l3 3v7zM17 7h5v3h-5"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  truck:'<path d="M2 5h12v11H2zM14 9h5l3 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  medal:'<path d="m5 2 5 8m9-8-5 8M9 2l3 5 3-5"/><circle cx="12" cy="15.6" r="6"/>',
  warning:'<path d="M12 2 1 21h22zM12 9v4m0 4v.1"/>',
  pause:'<path d="M8 4v16m8-16v16" stroke-width="5"/>',
}
export function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+drawings[name]+'</svg>'
}
