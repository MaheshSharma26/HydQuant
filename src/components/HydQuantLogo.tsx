interface HydQuantLogoProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export function HydQuantLogo({ size = 'md', inverted = false }: HydQuantLogoProps) {
  const boxSize =
    size === 'lg'
      ? 'h-11 w-11 text-lg rounded-xl'
      : size === 'sm'
        ? 'h-7 w-7 text-xs rounded-md'
        : 'h-9 w-9 text-sm rounded-lg';

  return (
    <span
      aria-label="HQ"
      className={`inline-flex items-center justify-center font-display font-extrabold tracking-tight whitespace-nowrap shrink-0 select-none border transition-colors ${boxSize} ${
        inverted
          ? 'border-[#0B1F4B]/20 bg-[#FCD72B] text-[#0B1F4B]'
          : 'border-[#0B1F4B] bg-[#0B1F4B] text-[#FCD72B]'
      }`}
    >
      HQ
    </span>
  );
}
