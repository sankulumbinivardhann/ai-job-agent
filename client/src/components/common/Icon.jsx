// Small line-icon set drawn for this app (24px grid, 1.75 stroke, currentColor).
// Decorative by default; pass `label` when the icon is the only content of a control.
const PATHS = {
  search: ['M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z', 'M15.5 15.5 20 20'],
  plan: ['M9 6.5h11', 'M9 12h11', 'M9 17.5h11', 'M4 6.5h1.5', 'M4 12h1.5', 'M4 17.5h1.5'],
  dedupe: ['M8.5 8.5h11v11h-11z', 'M5 15.5V4.5h11'],
  score: ['M4 20h16', 'M7 20v-6', 'M12 20V6', 'M17 20v-9'],
  retry: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M19.5 4.5v4h-4'],
  check: ['M5 12.5 9.5 17 19 7.5'],
  alert: ['M12 4.5 3 19.5h18L12 4.5Z', 'M12 10v4', 'M12 17h.01'],
  star: ['M12 3.8l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8L12 3.8Z'],
  pen: ['M4.5 19.5h4l10-10-4-4-10 10v4Z', 'M13 7l4 4'],
  external: ['M13.5 4.5h6v6', 'M19.5 4.5 11 13', 'M17 14v5.5H4.5V7H10'],
  arrowLeft: ['M19 12H5', 'M11 6l-6 6 6 6'],
  arrowRight: ['M5 12h14', 'M13 6l6 6-6 6'],
  chevronDown: ['M6 9l6 6 6-6'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  clock: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17Z', 'M12 7.5V12l3 2'],
  bookmark: ['M7 4h10v16l-5-3.5L7 20V4Z'],
  briefcase: ['M4 8h16v11H4z', 'M9 8V5.5h6V8', 'M4 13h16'],
  minus: ['M6 12h12'],
  document: ['M7 3.5h7l4 4v13H7z', 'M14 3.5V8h4', 'M10 12.5h5', 'M10 16h5'],
  compass: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17Z', 'M15 9l-1.8 4.2L9 15l1.8-4.2L15 9Z'],
  filter: ['M4 6h16', 'M7 12h10', 'M10 18h4'],
  copy: ['M8.5 8.5h11v11h-11z', 'M5 15.5V4.5h11'],
};

export default function Icon({ name, size = 20, filled = false, label, className }) {
  const paths = PATHS[name];
  if (!paths) return null;
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
