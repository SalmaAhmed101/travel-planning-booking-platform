'use client';

import React, { useState } from 'react';
import clsx from 'clsx';

export interface TabItem {
  id: string;
  label: string;
  content?: React.ReactNode;
}

export interface TabsProps {
  tabs: TabItem[];
  defaultTab?: string;
  activeTab?: string;
  onChange?: (id: string) => void;
  className?: string;
}

export function Tabs({
  tabs,
  defaultTab,
  activeTab,
  onChange,
  className,
}: TabsProps) {
  const [internalTab, setInternalTab] = useState(
    defaultTab ?? tabs[0]?.id ?? '',
  );
  const current = activeTab ?? internalTab;

  const handleSelect = (id: string) => {
    if (activeTab === undefined) setInternalTab(id);
    onChange?.(id);
  };

  const activeItem = tabs.find((t) => t.id === current);

  return (
    <div className={clsx('w-full', className)}>
      <div
        role="tablist"
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {tabs.map((tab) => {
          const isSelected = tab.id === current;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelect(tab.id)}
              className={clsx(
                'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                isSelected
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:border-border-strong hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {activeItem?.content !== undefined && (
        <div role="tabpanel" className="pt-4">
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
