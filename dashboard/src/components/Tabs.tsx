"use client";

import { useState, type ReactNode } from "react";

export interface Tab {
  id: string;
  label: string;
  count?: number; // small number next to the label
  alert?: boolean; // show the count in red (e.g. abnormal labs)
  content: ReactNode;
}

/** Simple tabs so a long case reads as a few short pages instead of one long scroll. */
export function Tabs({ tabs, initial }: { tabs: Tab[]; initial?: string }) {
  const [active, setActive] = useState(initial ?? tabs[0]?.id);
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  return (
    <div className="tabs">
      <div className="tab-strip" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === current?.id}
            className={`tab ${t.id === current?.id ? "on" : ""}`}
            onClick={() => setActive(t.id)}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && <span className={`tab-count ${t.alert ? "alert" : ""}`}>{t.count}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="tab-panel">
        {current?.content}
      </div>
    </div>
  );
}
