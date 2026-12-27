import React, { useCallback, useEffect, useState } from 'react';
import { FiClock, FiInfo } from 'react-icons/fi';
import { api } from '../../config/api';
import PageTemplate from '../../components/PageTemplate';
import NewsLoadingSkeleton from './NewsLoadingSkeleton';

const NEWS_TYPES = {
  new_module: 'Nuevo módulo',
  improvement: 'Mejora',
  announcement: 'Anuncio',
  update: 'Actualización',
  feature: 'Nueva funcionalidad',
};

export default function IdonNewsPage() {
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNews = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await api.get('/admin/idon-news/active');
      setNews(Array.isArray(response.data?.data) ? response.data.data : []);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message
        || requestError.response?.data?.error
        || requestError.message
        || 'No se pudieron cargar las novedades.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  return (
    <PageTemplate
      title="Novedades IDON"
      subtitle="Conoce las últimas actualizaciones y anuncios de la plataforma."
      loading={loading}
      loadingContent={<NewsLoadingSkeleton />}
      error={error}
      onRetry={loadNews}
      className="idon-news-page"
    >
      {news.length > 0 ? (
        <div className="news-grid">
          {news.map(item => (
            <article
              key={item.id}
              className={`news-card${item.is_highlight ? ' highlight' : ''}`}
            >
              <div className="news-card-header">
                <FiInfo size={22} className="news-card-icon" />
                <span className="news-card-type">
                  {NEWS_TYPES[item.type] || item.type}
                </span>
                {item.is_highlight && (
                  <span className="news-card-highlight" aria-label="Destacado">★</span>
                )}
              </div>
              <h2 className="news-card-title">{item.title}</h2>
              <p className="news-card-content">{item.content}</p>
              {item.image_url && (
                <div className="news-card-image">
                  <img src={item.image_url} alt={item.title} />
                </div>
              )}
              <div className="news-card-footer">
                <span className="news-card-date">
                  <FiClock size={12} />
                  {new Date(item.created_at).toLocaleDateString('es-EC', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="news-empty">
          <FiInfo size={48} className="news-empty-icon" />
          <h3>No hay novedades disponibles</h3>
          <p>Pronto compartiremos las últimas actualizaciones.</p>
        </div>
      )}
    </PageTemplate>
  );
}
