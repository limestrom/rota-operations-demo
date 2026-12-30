import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, type GroupRow } from '../api/client';

export interface PaletteNavItem {
  key: string;
  label: string;
}

export function CommandPalette({
  open,
  onClose,
  navItems,
  onSelectTab,
  onSelectGroup,
  canSearchGroups,
}: {
  open: boolean;
  onClose: () => void;
  navItems: PaletteNavItem[];
  onSelectTab: (key: string) => void;
  onSelectGroup: (groupId: number) => void;
  canSearchGroups: boolean;
}) {
  const [query, setQuery] = useState('');

  const { data: groupsData } = useQuery({
    queryKey: ['groups', 'all'],
    queryFn: () => apiFetch<{ groups: GroupRow[] }>('/api/groups'),
    enabled: open && canSearchGroups,
  });

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = query.trim().toLocaleLowerCase('tr-TR');

  const matchedNav = useMemo(
    () => navItems.filter((item) => !q || item.label.toLocaleLowerCase('tr-TR').includes(q)),
    [navItems, q],
  );

  const matchedGroups = useMemo(() => {
    if (!canSearchGroups) return [];
    const list = groupsData?.groups || [];
    if (!q) return list.slice(0, 6);
    return list
      .filter((g) =>
        [g.code, g.agency, g.guides, g.responsible].some((v) =>
          (v || '').toLocaleLowerCase('tr-TR').includes(q),
        ),
      )
      .slice(0, 8);
  }, [canSearchGroups, groupsData?.groups, q]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Hızlı arama" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          className="palette-input"
          placeholder="Grup kodu, acente, rehber veya sekme ara…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="palette-list">
          {matchedNav.length > 0 && (
            <div className="palette-group">
              <div className="palette-label">Sekmeler</div>
              {matchedNav.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="palette-item"
                  onClick={() => {
                    onSelectTab(item.key);
                    onClose();
                  }}
                >
                  <span>{item.label}</span>
                  <span className="badge">Git</span>
                </button>
              ))}
            </div>
          )}

          {matchedGroups.length > 0 && (
            <div className="palette-group">
              <div className="palette-label">Gruplar</div>
              {matchedGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="palette-item"
                  onClick={() => {
                    onSelectGroup(g.id);
                    onClose();
                  }}
                >
                  <span>
                    <strong>{g.code}</strong>{' '}
                    <span style={{ color: 'var(--text-3)' }}>· {g.agency || g.arrival}</span>
                  </span>
                  <span className="badge">{g.pax} PAX</span>
                </button>
              ))}
            </div>
          )}

          {matchedNav.length === 0 && matchedGroups.length === 0 && (
            <div className="empty" style={{ padding: 24 }}>
              Sonuç bulunamadı.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
