import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md" aria-label="EduLink Africa — accueil">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
        <rect width="32" height="32" rx="8" fill="var(--primary)" />
        <path
          d="M8 11.500c2.800-.900 5.400-.500 8 1.300 2.600-1.800 5.200-2.200 8-1.300v10c-2.800-.900-5.400-.500-8 1.300-2.600-1.800-5.200-2.200-8-1.300v-10Z"
          fill="none"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M16 12.800v10" stroke="#fff" strokeWidth="1.8" />
        <circle cx="23.500" cy="8.500" r="2.500" fill="var(--accent)" stroke="var(--primary)" strokeWidth="1.2" />
      </svg>
      <span className="whitespace-nowrap font-display text-[17px] font-bold tracking-tight text-ink">
        EduLink<span className="hidden font-medium text-muted min-[420px]:inline"> Africa</span>
      </span>
    </Link>
  );
}
