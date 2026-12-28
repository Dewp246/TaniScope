import logoDarkBg from '../../assets/logo-taniscope-latar-gelap.png';
import logoLightBg from '../../assets/logo-taniscope-latar-terang.png';

interface BrandLogoProps {
    variant?: 'dark' | 'light';
    size?: 'desktop' | 'mobile' | 'responsive';
    className?: string;
}

export function BrandLogo({ variant = 'light', size = 'responsive', className = '' }: BrandLogoProps) {
    const src = variant === 'dark' ? logoDarkBg : logoLightBg;

    const sizeClass =
        size === 'desktop'
            ? 'h-[37px] w-[188px]'
            : size === 'mobile'
              ? 'h-[29px] w-[148px]'
              : 'h-[29px] w-[148px] md:h-[37px] md:w-[188px]';

    return (
        <img
            src={src}
            alt="TaniScope"
            className={`block object-contain object-left select-none ${sizeClass} ${className}`}
            decoding="async"
        />
    );
}
