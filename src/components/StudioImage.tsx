import { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';

interface StudioImageProps {
  src: string;
  alt: string;
  className?: string;
  aspectClass?: string;
}

export function StudioImage({
  src,
  alt,
  className = '',
  aspectClass = 'aspect-[16/9]',
}: StudioImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`bg-[#292B27] border border-[#353734] rounded-2xl flex flex-col items-center justify-center p-8 text-center ${aspectClass} ${className}`}
        role="img"
        aria-label={alt}
      >
        <Compass className="w-6 h-6 text-[#D4FF3A] mb-3" strokeWidth={1.5} />
        <p className="text-xs font-mono text-[#A2A6A0] max-w-xs">{alt}</p>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden bg-[#292B27] border border-[#353734] rounded-2xl ${aspectClass} ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out hover:scale-[1.015]"
      />
    </div>
  );
}
