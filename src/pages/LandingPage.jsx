import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  MonitorSmartphone,
  Pause,
  Play,
} from 'lucide-react';
import PublicHeader from '../components/PublicHeader';

const deviceSlides = [
  { label: 'Todos los dispositivos', className: 'all' },
  { label: 'Computador', className: 'desktop' },
  { label: 'Tablet', className: 'tablet' },
  { label: 'Celular', className: 'phone' },
];

const benefits = [
  {
    icon: BarChart3,
    title: 'Decisiones con claridad',
    description: 'Consulta ventas, gastos y resultados con información actualizada.',
  },
  {
    icon: FileCheck2,
    title: 'Facturación electrónica',
    description: 'Emite comprobantes electrónicos y gestiona tu operación desde un solo lugar.',
  },
  {
    icon: Boxes,
    title: 'Inventario bajo control',
    description: 'Organiza tus productos y conoce sus movimientos en tiempo real.',
  },
  {
    icon: MonitorSmartphone,
    title: 'Tu negocio, donde estés',
    description: 'Accede a tus herramientas de gestión desde computador, tablet o celular.',
  },
];

const LandingPage = () => {
  const [activeDeviceSlide, setActiveDeviceSlide] = useState(0);
  const [isDeviceCarouselPlaying, setIsDeviceCarouselPlaying] = useState(() => (
    !window.matchMedia
    || !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));
  const touchStartX = useRef(null);

  useEffect(() => {
    if (!isDeviceCarouselPlaying) return undefined;

    const timeoutId = window.setTimeout(() => {
      setActiveDeviceSlide((current) => (current + 1) % deviceSlides.length);
    }, 6000);

    return () => window.clearTimeout(timeoutId);
  }, [activeDeviceSlide, isDeviceCarouselPlaying]);

  const changeDeviceSlide = (offset) => {
    setActiveDeviceSlide((current) => (
      (current + offset + deviceSlides.length) % deviceSlides.length
    ));
  };

  const handleDeviceSwipe = (event) => {
    const startX = touchStartX.current;
    const endX = event.changedTouches[0]?.screenX;
    touchStartX.current = null;

    if (startX === null || typeof endX !== 'number' || Math.abs(startX - endX) < 40) return;
    changeDeviceSlide(startX > endX ? 1 : -1);
  };

  const activeSlide = deviceSlides[activeDeviceSlide];

  return (
  <div className="landing-container">
    <PublicHeader />

    <main className="landing-main">
      <section className="landing-hero">
        <img
          className="landing-hero__image"
          src="https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=2400&q=85"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
        />
        <div className="landing-hero__overlay" />
        <div className="landing-hero__content">
          <h1 className="hero-title">IDON Control: gestión de ventas, inventario y operaciones.</h1>
          <p className="landing-hero__subtitle">
            Una plataforma integral para administrar tu negocio con información clara,
            procesos conectados y más tiempo para crecer.
          </p>
          <div className="landing-hero__actions">
            <Link className="landing-button landing-button--primary" to="/precios">
              Empieza ahora <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <a className="landing-button landing-button--outline" href="#beneficios">
              Ver características
            </a>
          </div>
        </div>
      </section>

      <section className="landing-product" id="producto" aria-labelledby="landing-product-title">
        <div className="landing-section-heading">
          <h2 id="landing-product-title">IDON en todos tus dispositivos</h2>
          <p>
            Administra tu negocio desde computador, tablet o celular, con la misma información
            siempre a mano.
          </p>
        </div>
        <div className="landing-device-viewport">
          <div
            id="landing-device-stage"
            key={activeDeviceSlide}
            className={`landing-devices landing-devices--${activeSlide.className}`}
            role="group"
            aria-label={`Vista ${activeDeviceSlide + 1} de ${deviceSlides.length}: ${activeSlide.label}`}
            onTouchStart={(event) => {
              touchStartX.current = event.changedTouches[0]?.screenX ?? null;
            }}
            onTouchEnd={handleDeviceSwipe}
          >
            <div className="landing-device landing-device--desktop">
              <div className="landing-device__monitor">
                <div className="landing-device__monitor-frame">
                  <div className="landing-device__screen">
                    <img
                      src="/landing-devices/desktop.png"
                      alt="Panel de IDON Control en computador"
                      width="1918"
                      height="832"
                      loading="lazy"
                    />
                  </div>
                </div>
                <div className="landing-device__monitor-neck" />
                <div className="landing-device__monitor-stand" />
              </div>
            </div>

            <div className="landing-device landing-device--tablet">
              <div className="landing-device__tablet-frame">
                <span className="landing-device__tablet-camera" aria-hidden="true" />
                <div className="landing-device__screen">
                  <img
                    src="/landing-devices/tablet.png"
                    alt="IDON Control abierto en una tablet"
                    width="537"
                    height="715"
                    loading="lazy"
                  />
                </div>
              </div>
            </div>

            <div className="landing-device landing-device--phone">
              <div className="landing-device__phone-frame">
                <span className="landing-device__phone-camera" aria-hidden="true" />
                <span className="landing-device__phone-home" aria-hidden="true" />
                <div className="landing-device__screen">
                  <img
                    src="/landing-devices/mobile.png"
                    alt="IDON Control abierto en un celular"
                    width="415"
                    height="715"
                    loading="lazy"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div
          className="landing-carousel-controls"
          role="group"
          aria-label="Controles del carrusel"
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight') {
              event.preventDefault();
              changeDeviceSlide(1);
            } else if (event.key === 'ArrowLeft') {
              event.preventDefault();
              changeDeviceSlide(-1);
            }
          }}
        >
          <button
            className="landing-carousel-controls__arrow"
            type="button"
            aria-label="Mostrar vista anterior"
            aria-controls="landing-device-stage"
            onClick={() => changeDeviceSlide(-1)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div
            className="landing-carousel-controls__slides"
            role="group"
            aria-label="Seleccionar vista"
          >
            {deviceSlides.map((slide, index) => (
              <button
                className={`landing-carousel-controls__dot${index === activeDeviceSlide ? ' is-active' : ''}`}
                key={slide.className}
                type="button"
                aria-label={`Mostrar: ${slide.label}`}
                aria-pressed={index === activeDeviceSlide}
                aria-controls="landing-device-stage"
                onClick={() => setActiveDeviceSlide(index)}
              />
            ))}
          </div>
          <span className="landing-carousel-controls__label">{activeSlide.label}</span>
          <button
            className="landing-carousel-controls__arrow"
            type="button"
            aria-label="Mostrar vista siguiente"
            aria-controls="landing-device-stage"
            onClick={() => changeDeviceSlide(1)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
          <button
            className="landing-carousel-controls__toggle"
            type="button"
            aria-label={isDeviceCarouselPlaying ? 'Pausar rotación' : 'Reanudar rotación'}
            aria-pressed={!isDeviceCarouselPlaying}
            onClick={() => setIsDeviceCarouselPlaying((playing) => !playing)}
          >
            {isDeviceCarouselPlaying
              ? <Pause size={16} aria-hidden="true" />
              : <Play size={16} aria-hidden="true" />}
          </button>
        </div>
      </section>

      <section className="landing-benefits" id="beneficios" aria-labelledby="landing-benefits-title">
        <div className="landing-section-heading">
          <h2 id="landing-benefits-title">Control confiable para cada día</h2>
          <p>Las funciones esenciales para llevar una operación más ordenada y conectada.</p>
        </div>
        <div className="landing-benefits__grid">
          {benefits.map(({ icon: Icon, title, description }) => (
            <article className="landing-benefit" key={title}>
              <span className="landing-benefit__icon">
                <Icon size={22} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-cta" aria-labelledby="landing-cta-title">
        <div>
          <div className="landing-cta__badge" aria-label="IDON Control">
            <img src="/LOGO_IDON__3_blanco.png" alt="" aria-hidden="true" />
          </div>
          <h2 id="landing-cta-title">Tu negocio merece una gestión más simple.</h2>
          <p>Conoce los planes y encuentra el que mejor se adapta a tu operación.</p>
        </div>
        <Link className="landing-button landing-button--primary" to="/precios">
          Conocer los planes <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>
    </main>
  </div>
  );
};

export default LandingPage;
