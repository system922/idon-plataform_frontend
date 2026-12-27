import React, { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  FiAlertCircle,
  FiBarChart2,
  FiCheckCircle,
  FiDownload,
  FiFileText,
  FiFolder,
  FiInfo,
  FiSend,
  FiUpload,
  FiX
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import './AtsPage.css';

const SECTIONS = [
  { id: 'panel', label: 'Panel ATS', icon: FiBarChart2 },
  { id: 'workspace', label: 'Workspace', icon: FiFolder },
  { id: 'upload', label: 'Cargar XMLs', icon: FiUpload },
  { id: 'documents', label: 'Documentos', icon: FiFileText },
  { id: 'verify', label: 'Verificación', icon: FiCheckCircle },
  { id: 'generate', label: 'Generar ATS', icon: FiSend }
];

const RECENT_DOCUMENTS = [
  { reference: '001-001-000000123', type: 'Factura', issuer: 'Proveedor Demo S.A.', status: 'Procesado' },
  { reference: '001-001-000000122', type: 'Retención recibida', issuer: 'Servicios Ecuador Cía. Ltda.', status: 'Procesado' },
  { reference: '001-001-000000121', type: 'Nota de crédito', issuer: 'Distribuidora Central', status: 'Revisar' }
];

const DOCUMENTS = [
  { reference: '001-001-000000123', type: 'Factura', issuer: 'Proveedor Demo S.A.', status: 'Procesado' },
  { reference: '001-001-000000122', type: 'Retención recibida', issuer: 'Servicios Ecuador Cía. Ltda.', status: 'Procesado' },
  { reference: '001-001-000000121', type: 'Nota de crédito', issuer: 'Distribuidora Central', status: 'Revisar' },
  { reference: '001-001-000000120', type: 'Factura', issuer: 'Comercial Andina', status: 'Procesado' }
];

function StatusBadge({ status }) {
  const isWarning = status === 'Revisar';
  return (
    <span className={`ats-status ${isWarning ? 'ats-status--warning' : 'ats-status--success'}`}>
      {isWarning ? <FiAlertCircle size={13} /> : <FiCheckCircle size={13} />}
      {status}
    </span>
  );
}

function AtsPanel() {
  return (
    <>
      <div className="ats-kpi-grid">
        <article className="ats-kpi"><span>Ventas desde BD</span><strong>248</strong></article>
        <article className="ats-kpi"><span>Compras cargadas</span><strong>36</strong></article>
        <article className="ats-kpi"><span>Retenciones recibidas</span><strong>18 / 21</strong></article>
        <article className="ats-kpi"><span>Anulados detectados</span><strong>2</strong></article>
      </div>

      <section className="ats-panel">
        <header className="ats-panel__header">
          <h2>Últimos documentos procesados</h2>
        </header>
        <div className="ats-table-wrap">
          <table className="ats-table">
            <thead>
              <tr><th>Clave / Referencia</th><th>Tipo</th><th>Emisor</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {RECENT_DOCUMENTS.map(document => (
                <tr key={document.reference}>
                  <td><code>{document.reference}</code></td>
                  <td>{document.type}</td>
                  <td>{document.issuer}</td>
                  <td><StatusBadge status={document.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function AtsWorkspace() {
  return (
    <>
      <div className="ats-alert ats-alert--info">
        <FiInfo size={20} />
        <div>
          <strong>Workspace del período</strong>
          <p>Revisa el estado del mes antes de generar el ATS.</p>
        </div>
      </div>
      <section className="ats-panel">
        <header className="ats-panel__header"><h2>Resumen del período</h2></header>
        <div className="ats-panel__body">
          <p>El workspace consolidará los datos de ventas con los XMLs cargados para el período seleccionado.</p>
          <div className="ats-workspace-grid">
            <div><span>Documentos</span><strong>284</strong></div>
            <div><span>XMLs cargados</span><strong>36</strong></div>
            <div><span>Pendientes de revisión</span><strong>2</strong></div>
          </div>
        </div>
      </section>
    </>
  );
}

function AtsUpload() {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [processed, setProcessed] = useState(false);

  const addFiles = fileList => {
    const xmlFiles = Array.from(fileList || []).filter(file =>
      file.name.toLowerCase().endsWith('.xml')
    );
    setFiles(current => [...current, ...xmlFiles]);
    setProcessed(false);
  };

  const removeFile = index => {
    setFiles(current => current.filter((_, fileIndex) => fileIndex !== index));
    setProcessed(false);
  };

  return (
    <>
      <div className="ats-alert ats-alert--info">
        <FiInfo size={20} />
        <div>
          <strong>Clasificación automática</strong>
          <p>Sube facturas, notas de crédito y retenciones; la interfaz mostrará la cola de archivos.</p>
        </div>
      </div>

      <section className="ats-panel">
        <div className="ats-panel__body">
          <button
            type="button"
            className="ats-dropzone"
            onClick={() => inputRef.current?.click()}
          >
            <FiUpload size={42} />
            <strong>Arrastra tus XMLs aquí o haz clic</strong>
            <span>Solo archivos .xml autorizados por el SRI</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".xml"
            multiple
            hidden
            onChange={event => addFiles(event.target.files)}
          />
        </div>
      </section>

      <section className="ats-panel">
        <header className="ats-panel__header"><h2>Cola de archivos</h2></header>
        <div className="ats-panel__body">
          {files.length === 0 ? (
            <p className="ats-empty">No has seleccionado archivos.</p>
          ) : (
            <div className="ats-file-list">
              {files.map((file, index) => (
                <div className="ats-file" key={`${file.name}-${file.lastModified}`}>
                  <FiFileText size={18} />
                  <span>
                    <strong>{file.name}</strong>
                    <small>{(file.size / 1024).toFixed(1)} KB</small>
                  </span>
                  <button type="button" onClick={() => removeFile(index)} aria-label={`Eliminar ${file.name}`}>
                    <FiX size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {processed && (
            <div className="ats-alert ats-alert--success">
              <FiCheckCircle size={20} />
              <div><strong>Archivos procesados</strong><p>La cola fue simulada correctamente en esta vista frontend.</p></div>
            </div>
          )}
          <div className="ats-actions">
            <button
              type="button"
              className="ats-button ats-button--primary"
              disabled={files.length === 0}
              onClick={() => setProcessed(true)}
            >
              Procesar archivos
            </button>
            <button
              type="button"
              className="ats-button"
              disabled={files.length === 0}
              onClick={() => { setFiles([]); setProcessed(false); }}
            >
              Limpiar
            </button>
          </div>
        </div>
      </section>
    </>
  );
}

function AtsDocuments() {
  return (
    <section className="ats-panel">
      <header className="ats-panel__header"><h2>Documentos cargados</h2></header>
      <div className="ats-table-wrap">
        <table className="ats-table">
          <thead>
            <tr><th>Clave / Referencia</th><th>Tipo</th><th>Emisor</th><th>Estado</th></tr>
          </thead>
          <tbody>
            {DOCUMENTS.map(document => (
              <tr key={document.reference}>
                <td><code>{document.reference}</code></td>
                <td>{document.type}</td>
                <td>{document.issuer}</td>
                <td><StatusBadge status={document.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AtsVerification() {
  return (
    <section className="ats-panel ats-verification">
      <div className="ats-verification__icon"><FiCheckCircle size={34} /></div>
      <h2>Verificación previa completada</h2>
      <p>Los cruces principales están listos. Se detectaron 2 documentos que requieren revisión.</p>
      <div className="ats-verification__grid">
        <div><span>Facturas conciliadas</span><strong>248 / 248</strong></div>
        <div><span>Retenciones conciliadas</span><strong>18 / 21</strong></div>
        <div><span>Anulados detectados</span><strong>2</strong></div>
      </div>
    </section>
  );
}

function AtsGenerate() {
  const [generated, setGenerated] = useState(false);

  return (
    <section className="ats-panel ats-generate">
      <FiSend size={52} />
      <h2>¿Listo para declarar?</h2>
      <p>Consolidaremos los datos de ventas con los XMLs cargados para generar el archivo ATS.</p>
      <button
        type="button"
        className="ats-button ats-button--primary"
        onClick={() => setGenerated(true)}
      >
        <FiDownload size={17} />
        Generar y descargar ATS
      </button>
      {generated && (
        <div className="ats-alert ats-alert--success">
          <FiCheckCircle size={20} />
          <div><strong>Generación simulada</strong><p>La descarga real se conectará al backend en una siguiente fase.</p></div>
        </div>
      )}
    </section>
  );
}

export default function AtsPage() {
  const navigate = useNavigate();
  const { section } = useParams();
  const activeSection = SECTIONS.some(item => item.id === section) ? section : 'panel';

  const changeSection = id => {
    navigate(id === 'panel' ? '/app/ats' : `/app/ats/${id}`);
  };

  const renderSection = () => {
    switch (activeSection) {
      case 'workspace': return <AtsWorkspace />;
      case 'upload': return <AtsUpload />;
      case 'documents': return <AtsDocuments />;
      case 'verify': return <AtsVerification />;
      case 'generate': return <AtsGenerate />;
      default: return <AtsPanel />;
    }
  };

  return (
    <PageTemplate
      title="ATS"
      subtitle="Anexo Transaccional Simplificado"
      theme="business"
      loading={false}
    >
      <div className="ats-page">
        <nav className="ats-tabs" aria-label="Secciones ATS">
          {SECTIONS.map(item => {
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                className={`ats-tab ${activeSection === item.id ? 'ats-tab--active' : ''}`}
                onClick={() => changeSection(item.id)}
              >
                <Icon size={17} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="ats-content">{renderSection()}</div>
      </div>
    </PageTemplate>
  );
}
