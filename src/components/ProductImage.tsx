import { useState } from 'react';
import { Gem } from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function ProductImage({ src, alt, className = '' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 via-zinc-200 to-zinc-100 text-zinc-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Gem className="h-7 w-7 text-zinc-400 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium px-3 text-center line-clamp-1 text-zinc-500">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
