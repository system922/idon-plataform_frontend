import React, { useRef } from 'react';
import './SectionTabs.css';

export default function SectionTabs({
  items,
  activeKey,
  onChange,
  ariaLabel,
  idPrefix = 'section-tabs',
  className = '',
}) {
  const tabRefs = useRef([]);
  const panelId = `${idPrefix}-panel`;

  const handleKeyDown = (event, currentIndex) => {
    const enabledIndices = items.reduce((indices, item, index) => {
      if (!item.disabled) indices.push(index);
      return indices;
    }, []);
    const currentPosition = enabledIndices.indexOf(currentIndex);
    if (currentPosition < 0 || enabledIndices.length === 0) return;

    let nextPosition;
    switch (event.key) {
      case 'ArrowRight':
        nextPosition = (currentPosition + 1) % enabledIndices.length;
        break;
      case 'ArrowLeft':
        nextPosition = (currentPosition - 1 + enabledIndices.length) % enabledIndices.length;
        break;
      case 'Home':
        nextPosition = 0;
        break;
      case 'End':
        nextPosition = enabledIndices.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextIndex = enabledIndices[nextPosition];
    onChange(items[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      className={`section-tabs ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      {items.map((item, index) => {
        const isActive = activeKey === item.id;
        return (
          <button
            ref={element => { tabRefs.current[index] = element; }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${item.id}`}
            aria-selected={isActive}
            aria-controls={panelId}
            tabIndex={isActive ? 0 : -1}
            className={`section-tabs__tab${isActive ? ' is-active' : ''}`}
            key={item.id}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            onKeyDown={event => handleKeyDown(event, index)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
