import React from 'react';
import { APP_VERSION_TAG } from '../constants/version';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

export const AppLogo: React.FC<AppLogoProps> = ({
  size = 'md',
  showText = true,
  className = ''
}) => {
  // Dimensions mapping for the official app logo image
  const sizeClasses = {
    sm: 'w-7 h-7',
    md: 'w-8 h-8 md:w-9 md:h-9',
    lg: 'w-12 h-12',
    xl: 'w-20 h-20'
  };

  return (
    <div className={`flex items-center gap-2 ${className} shrink-0`}>
      {/* Official App Logo without any box, cell, border or enclosing frame */}
      <img 
        src="./logo.png" 
        alt="The Principal Logo" 
        className={`${sizeClasses[size]} shrink-0 object-contain select-none transition-transform duration-200 hover:scale-105`}
        onError={(e) => {
          const target = e.currentTarget as HTMLImageElement;
          if (!target.src.endsWith('/logo.png')) {
            target.src = '/logo.png';
          }
        }}
      />

      {/* Version Number badge in place of the English text */}
      {showText && (
        <div className="flex items-center select-none shrink-0 relative z-30">
          <span className="font-mono font-black text-xs md:text-sm px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/80 shadow-xs shrink-0 whitespace-nowrap" title="رقم الإصدار">
            {APP_VERSION_TAG}
          </span>
        </div>
      )}
    </div>
  );
};
