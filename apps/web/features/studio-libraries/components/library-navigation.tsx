import Link from 'next/link';

const destinations = [
  ['/assets', 'Assets'],
  ['/templates', 'Templates'],
  ['/components', 'Components'],
  ['/styles', 'Styles'],
  ['/brands', 'Brands'],
] as const;

export function LibraryNavigation({ active }: { active: string }) {
  return (
    <nav aria-label="Library" className="mb-4 flex flex-wrap gap-2 border-b border-border pb-3">
      {destinations.map(([href, title]) => (
        <Link
          key={href}
          href={href}
          className={href === active ? 'studio-primary' : 'edit-button'}
          aria-current={href === active ? 'page' : undefined}
        >
          {title}
        </Link>
      ))}
    </nav>
  );
}
