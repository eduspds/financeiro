'use client';

import { useState } from 'react';
import { FolderKanban, Users } from 'lucide-react';
import { SpaceModal } from '@/components/SpaceModal';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';

export function SpaceSelector() {
  const { spaces, activeSpace, selectSpace } = useAuthSpace();
  const [modalOpen, setModalOpen] = useState(false);

  const defaultModalTab =
    activeSpace?.myRole === 'OWNER' ? 'invite' : 'create';

  return (
    <>
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="relative flex items-center">
          <FolderKanban className="pointer-events-none absolute left-2.5 h-4 w-4 text-emerald-600" />
          <select
            aria-label="Selecionar espaço"
            value={activeSpace?.id ?? ''}
            onChange={(e) => selectSpace(e.target.value)}
            disabled={spaces.length === 0}
            className="h-9 max-w-36 truncate rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-6 text-xs font-semibold text-slate-800 transition hover:border-slate-300 focus:border-emerald-500 focus:bg-white focus:outline-none disabled:opacity-60 sm:max-w-44 sm:text-sm"
          >
            {spaces.length === 0 ? (
              <option value="">Sem espaço</option>
            ) : (
              spaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {space.name}
                  {space.type === 'SHARED' ? ' • Casa' : ''}
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          title="Criar espaço ou gerenciar convites"
          aria-label="Criar espaço ou gerenciar convites"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 hover:text-emerald-700"
        >
          <Users className="h-4 w-4 text-emerald-600" />
        </button>
      </div>

      {modalOpen && (
        <SpaceModal
          isOpen={modalOpen}
          initialTab={defaultModalTab}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}
