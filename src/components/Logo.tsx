export function Logo({ className = "size-6" }: { className?: string }) {
  // Энгийн "spark" — олон agent нэг төвд
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden>
      {[0, 45, 90, 135].map((r) => (
        <rect key={r} x="11" y="2" width="2" height="20" rx="1" fill="var(--accent)" transform={`rotate(${r} 12 12)`} />
      ))}
      <circle cx="12" cy="12" r="3.2" fill="var(--bg)" stroke="var(--accent)" strokeWidth="2" />
    </svg>
  );
}
