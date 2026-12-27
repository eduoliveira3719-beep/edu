import React, { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { fetchProtectedPhotoBlobUrl } from '../../services/inventoryContractsApi';

interface ProtectedPhotoProps {
  photoId: string;
  bearerToken?: string;
  clientToken?: string;
  alt: string;
  className?: string;
}

export const ProtectedPhoto: React.FC<ProtectedPhotoProps> = ({
  photoId,
  bearerToken,
  clientToken,
  alt,
  className = 'w-20 h-20 object-cover rounded-xl border border-[#2a2e3f]',
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    setSrc(null);

    void fetchProtectedPhotoBlobUrl(photoId, { bearerToken, clientToken }).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (!url) {
        setFailed(true);
      } else {
        objectUrl = url;
        setSrc(url);
      }
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId, bearerToken, clientToken]);

  if (failed) {
    return (
      <div className={`${className} bg-[#101218] flex flex-col items-center justify-center text-gray-500 gap-1 p-1 text-center`}>
        <ImageOff className="w-4 h-4" />
        <span className="text-[10px]">Foto indisponível</span>
      </div>
    );
  }

  if (!src) {
    return (
      <div className={`${className} bg-[#101218] flex items-center justify-center text-gray-500`}>
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    );
  }

  return (
    <a href={src} target="_blank" rel="noopener noreferrer" title="Abrir foto em tamanho maior">
      <img src={src} alt={alt} referrerPolicy="no-referrer" className={className} />
    </a>
  );
};
