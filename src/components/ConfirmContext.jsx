import React, { createContext, useContext, useState } from 'react';
import ConfirmModal, { useConfirm } from './ConfirmModal';

const ConfirmContext = createContext(null);

const getSuccessTitle = (message) => {
  const text = typeof message === 'string' ? message.trim().replace(/^✅\s*/, '') : '';
  if (!text) return 'Operación completada';

  const action = text.match(
    /^(.+?\b(?:actualizad[oa]s?|modificad[oa]s?|cread[oa]s?|eliminad[oa]s?|borrad[oa]s?|registrad[oa]s?|guardad[oa]s?|enviad[oa]s?|subid[oa]s?|cargad[oa]s?|duplicad[oa]s?|activad[oa]s?|desactivad[oa]s?|aplicad[oa]s?|aprobad[oa]s?|reactivad[oa]s?|suspendid[oa]s?))\b/i
  );
  return action?.[1]?.trim() || text.split(/[.!?\n]/, 1)[0].trim();
};

export const useConfirmContext = () => {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error('useConfirmContext must be used within ConfirmProvider');
  }
  return context;
};

// Hook para mostrar alertas simples (sin confirmación)
export const useAlert = () => {
  const { showConfirm } = useConfirmContext();
  
  return {
    info: (message, title = 'Información') => {
      return showConfirm({
        message,
        title,
        danger: false,
        confirmText: 'Aceptar',
        cancelText: null,
        onConfirm: () => {},
      });
    },
    success: (message, title) => {
      const successTitle = !title || title === '✅ Éxito' || title === 'Éxito'
        ? getSuccessTitle(message)
        : title;
      return showConfirm({
        message,
        title: successTitle,
        danger: false,
        confirmText: 'Aceptar',
        cancelText: null,
        onConfirm: () => {},
      });
    },
    error: (message, title = '❌ Error') => {
      return showConfirm({
        message,
        title,
        danger: true,
        confirmText: 'Aceptar',
        cancelText: null,
        onConfirm: () => {},
      });
    },
    warning: (message, title = '⚠️ Advertencia') => {
      return showConfirm({
        message,
        title,
        type: 'warning',
        danger: false,
        confirmText: 'Aceptar',
        cancelText: null,
        onConfirm: () => {},
      });
    },
  };
};

export const ConfirmProvider = ({ children }) => {
  const { isOpen, open, close, confirm, config } = useConfirm();

  const showConfirm = (options, extraOptions = {}) => {
    const normalized = typeof options === 'string'
      ? { message: options, ...extraOptions }
      : { ...options, ...extraOptions };

    return new Promise((resolve) => {
      open({
        ...normalized,
        onConfirm: async () => {
          await normalized.onConfirm?.();
          resolve(true);
        },
        onCancel: () => {
          normalized.onCancel?.();
          resolve(false);
        },
      });
    });
  };

  return (
    <ConfirmContext.Provider value={{ showConfirm }}>
      {children}
      <ConfirmModal
        isOpen={isOpen}
        title={config.title}
        message={config.message}
        type={config.type}
        confirmText={config.confirmText}
        cancelText={config.cancelText}
        danger={config.danger}
        onConfirm={confirm}
        onCancel={close}
      />
    </ConfirmContext.Provider>
  );
};