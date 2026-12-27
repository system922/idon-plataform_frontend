import React, { useEffect, useState } from 'react';
import Modal from '../../../components/General/Modal';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';

export default function RetornablesDateRangeModal({
  isOpen,
  startDate,
  endDate,
  onApply,
  onClose
}) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');

  useEffect(() => {
    if (isOpen) {
      setLocalStart(startDate || '');
      setLocalEnd(endDate || '');
    }
  }, [isOpen, startDate, endDate]);

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={isOpen}
      onClose={onClose}
      title="Seleccionar fechas"
      size="sm"
      footer={(
        <ButtonGroup>
          <IconTextButton variant="" size="sm" onClick={onClose}>
            Cancelar
          </IconTextButton>
          <IconTextButton
            variant="primary"
            size="sm"
            disabled={!localStart || !localEnd || localStart > localEnd}
            onClick={() => onApply(localStart, localEnd)}
          >
            Aplicar
          </IconTextButton>
        </ButtonGroup>
      )}
    >
      <div className="retornables-date-range-picker">
        <label>
          Desde
          <input
            type="date"
            value={localStart}
            onChange={event => setLocalStart(event.target.value)}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            value={localEnd}
            onChange={event => setLocalEnd(event.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}
