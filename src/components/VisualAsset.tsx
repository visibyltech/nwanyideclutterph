import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { REAL_PHOTOS } from '../lib/catalogDefaults';

interface VisualAssetProps {
  imageUrl?: string;
  visualKey?: string;
  alt: string;
  className?: string;
}

function getFallbackPhoto(visualKey?: string): string {
  switch ((visualKey || '').toLowerCase()) {
    case 'fridge':
    case 'kitchen':
      return REAL_PHOTOS.fridgeKitchen;
    case 'ac':
    case 'washer':
      return REAL_PHOTOS.acLiving;
    case 'tv':
    case 'desk':
    case 'electronics':
      return REAL_PHOTOS.smartTv;
    case 'bed':
    case 'bedroom':
      return REAL_PHOTOS.kingBed;
    case 'duplex':
    case 'terrace':
    case 'apartment':
    case 'bungalow':
    case 'land':
    case 'commercial':
      return REAL_PHOTOS.duplex;
    case 'sofa':
    case 'dining':
    case 'decor':
    default:
      return REAL_PHOTOS.sofa;
  }
}

export function VisualAsset({ imageUrl, visualKey, alt, className = '' }: VisualAssetProps) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  const srcToUse = imageUrl && !primaryFailed ? imageUrl : getFallbackPhoto(visualKey);

  if (fallbackFailed) {
    return (
      <div className={`relative overflow-hidden bg-ash-100 flex items-center justify-center text-ash-400 ${className}`}>
        <ImageOff className="w-7 h-7" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-ash-100 ${className}`}>
      <img
        src={srcToUse}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          if (imageUrl && !primaryFailed) {
            setPrimaryFailed(true);
          } else {
            setFallbackFailed(true);
          }
        }}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
