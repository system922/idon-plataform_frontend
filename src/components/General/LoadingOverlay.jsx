// src/components/General/LoadingOverlay.jsx
import React from 'react';

const isologo = `${process.env.PUBLIC_URL}/isotipo.png`;

export const LoadingOverlay = ({
  message = 'Cargando...',
  fullScreen = true,
  showLogo = true,
  backgroundColor = '#ffffff',
  mutedColor = '#475569'
}) => {
  return (
    <div style={{
      position: fullScreen ? 'fixed' : 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: backgroundColor,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: fullScreen ? '100vh' : '100%',
      overflow: 'hidden',
      boxSizing: 'border-box',
      zIndex: 9999
    }} role="status" aria-live="polite" aria-label={message || 'Cargando'}>
      {showLogo && (
        <div
          aria-label="IDON"
          role="img"
          style={{
            position: 'relative',
            width: '56px',
            height: '56px',
            maxWidth: '56px',
            maxHeight: '56px',
            flex: '0 0 56px',
            overflow: 'hidden',
            background: 'transparent',
          }}
        >
          <img
            src={isologo}
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              display: 'block'
            }}
          />
          <img
            src={isologo}
            alt=""
            aria-hidden="true"
            className="idon-loading-reveal"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              display: 'block',
              filter: 'grayscale(1) brightness(1.35) opacity(0.85)'
            }}
          />
        </div>
      )}

      {!showLogo && (
        <div
          role="progressbar"
          aria-label={message || 'Cargando'}
          style={{
            width: '32px',
            height: '32px',
            flex: '0 0 32px',
            border: '3px solid #e2e8f0',
            borderTopColor: '#f97316',
            borderRadius: '50%',
            animation: 'idonLoaderSpin 0.8s linear infinite',
          }}
        />
      )}

      {message && (
        <div style={{
          marginTop: '16px',
          fontSize: '1rem',
          color: mutedColor,
          fontWeight: 400,
          fontFamily: 'Inter, Montserrat, sans-serif',
          textAlign: 'center'
        }}>
          {message}
        </div>
      )}

      <style>{`
        @keyframes idonLoaderSpin {
          to { transform: rotate(360deg); }
        }
        @keyframes idonLogoReveal {
          0% { clip-path: inset(0 0 0 0); }
          70% { clip-path: inset(0 0 100% 0); }
          100% { clip-path: inset(0 0 100% 0); }
        }
        .idon-loading-reveal {
          animation: idonLogoReveal 2.4s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
};

export default LoadingOverlay;