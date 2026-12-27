import React from 'react';
import { FiAlertCircle } from 'react-icons/fi';
import '../../styles/General/Pages/BusinessSuspendedPage.css';

export default function BusinessSuspendedPage() {
  return (
    <main className="business-suspended-page">
      <section
        className="business-suspended-alert"
        role="alert"
        aria-labelledby="business-suspended-title"
      >
        <FiAlertCircle size={22} aria-hidden="true" />
        <div>
          <h1 id="business-suspended-title">Acceso suspendido</h1>
          <p>
            El negocio al que deseas acceder se encuentra suspendido. Si deseas habilitar el acceso,
            comunícate con{' '}
            <a href="mailto:soporte@idonplataform.site">IDON Control</a>.
          </p>
        </div>
      </section>
    </main>
  );
}
