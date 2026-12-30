import React from 'react';
import { Bath, BedDouble, MapPin, Maximize2 } from 'lucide-react';
import { formatNgn } from '../lib/paymentMath';
import { useRouter } from '../lib/router';
import type { Property } from '../types';
import { VisualAsset } from './VisualAsset';

const AVAILABILITY_LABEL: Record<Property['availability'], string> = {
  available: 'Available',
  reserved: 'Reserved',
  sold: 'Sold',
  rented: 'Rented',
};

export function PropertyCard({ property }: { property: Property }) {
  const { navigate } = useRouter();

  return (
    <article className="group h-full bg-white border border-ash-200 flex flex-col transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => navigate(`/property/${property.slug}`)}
        className="block w-full aspect-[4/3] overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blush-500"
      >
        <VisualAsset
          imageUrl={property.imageUrls?.[0]}
          visualKey={property.visualKey || property.propertyType.toLowerCase()}
          alt={property.title}
          className="w-full h-full transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </button>

      <div className="p-4 flex flex-col flex-1 gap-2">
        <div className="text-xs text-ash-500 flex items-center gap-1.5 truncate">
          <span className="font-medium text-blush-700">
            For {property.listingType === 'sale' ? 'Sale' : 'Rent'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{property.propertyType}</span>
          <span aria-hidden="true">·</span>
          <span>{AVAILABILITY_LABEL[property.availability]}</span>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/property/${property.slug}`)}
          className="text-left font-display text-base font-semibold text-ash-900 hover:text-blush-700 transition-colors line-clamp-2 leading-snug"
        >
          {property.title}
        </button>

        <p className="text-xs text-ash-600 flex items-center gap-1.5 truncate">
          <MapPin className="w-3.5 h-3.5 text-blush-600 shrink-0" />
          <span className="truncate">{property.location}</span>
        </p>

        <div className="flex items-center gap-4 text-xs text-ash-600 pt-1">
          {property.bedrooms > 0 && (
            <span className="inline-flex items-center gap-1">
              <BedDouble className="w-3.5 h-3.5 text-ash-400" />
              {property.bedrooms} Bed
            </span>
          )}
          {property.bathrooms > 0 && (
            <span className="inline-flex items-center gap-1">
              <Bath className="w-3.5 h-3.5 text-ash-400" />
              {property.bathrooms} Bath
            </span>
          )}
          {property.sizeSqm && property.sizeSqm > 0 && (
            <span className="inline-flex items-center gap-1">
              <Maximize2 className="w-3.5 h-3.5 text-ash-400" />
              {property.sizeSqm} sqm
            </span>
          )}
        </div>

        <div className="mt-auto pt-3 border-t border-ash-100 flex items-end justify-between gap-2">
          <div>
            <p className="font-mono tabular-nums text-base font-semibold text-ash-900">
              {formatNgn(property.price)}
              {property.listingType === 'rent' ? <span className="text-xs font-sans font-normal text-ash-500"> /yr</span> : ''}
            </p>
            <p className="text-xs text-ash-500">
              Deposit: <span className="font-mono tabular-nums">{formatNgn(property.requiredDeposit)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/property/${property.slug}`)}
            className="h-9 px-3.5 bg-ash-900 text-white text-xs font-medium hover:bg-blush-700 transition-colors whitespace-nowrap shrink-0"
          >
            Inspect
          </button>
        </div>
      </div>
    </article>
  );
}
