import React from 'react';
import { Avatar, Box } from '@mui/material';
import logo from '../../assets/logo.png';

const BRAND = '#0B2863';

/** Logo MW circular (la imagen se amplía un poco para recortar el borde gris). */
export const AiAvatar: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <Avatar
    alt="MovingWise"
    sx={{ width: size, height: size, bgcolor: '#fff', border: '1px solid #e0e3eb', flexShrink: 0 }}
    slotProps={{ img: { style: { transform: 'scale(1.18)' } } }}
    src={logo}
  />
);

export const UserAvatar: React.FC<{ photo?: string; initials: string; size?: number }> = ({
  photo,
  initials,
  size = 36,
}) => (
  <Avatar
    src={photo?.trim() ? photo : undefined}
    sx={{ width: size, height: size, bgcolor: BRAND, color: '#fff', fontSize: size * 0.4, fontWeight: 600, flexShrink: 0 }}
  >
    {initials || undefined}
  </Avatar>
);

/** Tres puntos animados; respeta prefers-reduced-motion. */
export const TypingDots: React.FC = () => (
  <Box
    aria-hidden
    sx={{
      display: 'inline-flex',
      gap: 0.5,
      alignItems: 'center',
      height: 20,
      '& span': {
        width: 7,
        height: 7,
        borderRadius: '50%',
        bgcolor: '#8a94ad',
        animation: 'mwDot 1.2s infinite ease-in-out',
      },
      '& span:nth-of-type(2)': { animationDelay: '0.15s' },
      '& span:nth-of-type(3)': { animationDelay: '0.3s' },
      '@keyframes mwDot': {
        '0%, 60%, 100%': { opacity: 0.35, transform: 'translateY(0)' },
        '30%': { opacity: 1, transform: 'translateY(-3px)' },
      },
      '@media (prefers-reduced-motion: reduce)': {
        '& span': { animation: 'none', opacity: 0.7 },
      },
    }}
  >
    <span />
    <span />
    <span />
  </Box>
);
