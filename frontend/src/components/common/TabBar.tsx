import React, { useRef } from 'react';

export type TabEntry = {
  id: string;
  label: string;
  closeable?: boolean;
};

type Props = {
  tabs: TabEntry[];
  activeId: string;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
};

const TabBar: React.FC<Props> = ({ tabs, activeId, onSelect, onClose }) => {
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activateByOffset = (currentIndex: number, offset: number) => {
    const nextIndex = (currentIndex + offset + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    onSelect(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, tab: TabEntry, index: number) => {
    switch (event.key) {
      case 'Enter':
      case ' ':
        event.preventDefault();
        onSelect(tab.id);
        break;
      case 'ArrowRight':
        event.preventDefault();
        activateByOffset(index, 1);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        activateByOffset(index, -1);
        break;
      default:
        break;
    }
  };

  return (
    <div className="tab-bar" role="tablist">
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          ref={(el) => {
            tabRefs.current[tab.id] = el;
          }}
          role="tab"
          aria-selected={tab.id === activeId}
          tabIndex={tab.id === activeId ? 0 : -1}
          className={`tab${tab.id === activeId ? ' tab--active' : ''}`}
          onClick={() => onSelect(tab.id)}
          onKeyDown={(event) => handleKeyDown(event, tab, index)}
        >
          <span className="tab__label">{tab.label}</span>
          {tab.closeable && (
            <button
              className="tab__close"
              onClick={e => { e.stopPropagation(); onClose(tab.id); }}
              aria-label={`Close ${tab.label}`}
            >
              ✕
            </button>
          )}
        </div>
      ))}
    </div>
  );
};

export default TabBar;
