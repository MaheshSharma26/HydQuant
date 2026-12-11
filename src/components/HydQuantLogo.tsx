interface HydQuantLogoProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export function HydQuantLogo({ size = 'md', inverted = false }: HydQuantLogoProps) {
  const boxSize =
    size === 'lg'
      ? 'h-11 w-11 text-base'
      : size === 'sm'
        ? 'h-7 w-7 text-[11px]'
        : 'h-9 w-9 text-xs';

  return (
    <span
      aria-label="HQ"
      className={`inline-flex items-center justify-center rounded-[2px] border font-editorial font-bold tracking-[0.12em] whitespace-nowrap shrink-0 select-none transition-colors ${boxSize} ${
        inverted
          ? 'border-[#E5C27D] bg-[#E5C27D] text-[#0A0A0A]'
          : 'border-white/25 bg-[#121212] text-white shadow-[2px_2px_0px_0px_rgba(229,194,125,0.35)]'
      }`}
    >
      HQ
    </span>
  );
}
