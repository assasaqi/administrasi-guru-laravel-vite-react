export function BrandLogo({
  size = 40,
  alt = 'Logo Lembaga',
  className = '',
  src = '/logo-horizontal.png',
}: {
  size?: number;
  alt?: string;
  className?: string;
  src?: string;
}) {
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
