'use client';

import { useState, type FormEvent } from 'react';
import { Check, Copy, Plus, Ticket, Trash2, Users, X } from 'lucide-react';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';
import { spacesApi } from '@/lib/api';
import { getSpaceRoleLabel } from '@/lib/format';
import type { SpaceInvite, SpaceType } from '@/types/finance';

export type SpaceModalTab = 'create' | 'join' | 'invite';

interface SpaceModalProps {
  isOpen: boolean;
  initialTab?: SpaceModalTab;
  onClose: () => void;
}

export function SpaceModal({
  isOpen,
  initialTab = 'create',
  onClose,
}: SpaceModalProps) {
  const { activeSpace, refreshSession, selectSpace } = useAuthSpace();
  const isOwner = activeSpace?.myRole === 'OWNER';

  const [tab, setTab] = useState<SpaceModalTab>(initialTab);
  const [spaceName, setSpaceName] = useState('');
  const [spaceType, setSpaceType] = useState<SpaceType>('PERSONAL');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [inviteRole, setInviteRole] = useState<'MEMBER' | 'VIEWER'>('MEMBER');
  const [invites, setInvites] = useState<SpaceInvite[]>([]);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  async function loadInvitesForSpace(spaceId: string) {
    try {
      const list = await spacesApi.listInvites(spaceId);
      setInvites(list.filter((inv) => inv.status === 'PENDING'));
    } catch {
      setInvites([]);
    }
  }

  function handleSelectTab(nextTab: SpaceModalTab) {
    setTab(nextTab);
    setError(null);
    setSuccessMessage(null);
    if (nextTab === 'invite' && activeSpace && isOwner) {
      void loadInvitesForSpace(activeSpace.id);
    }
  }

  async function handleCreateSpace(event: FormEvent) {
    event.preventDefault();
    if (!spaceName.trim()) {
      setError('Informe um nome para o espaço.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const created = await spacesApi.create({
        name: spaceName.trim(),
        type: spaceType,
      });
      await refreshSession();
      selectSpace(created.id);
      setSpaceName('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao criar o espaço.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAcceptInvite(event: FormEvent) {
    event.preventDefault();
    if (!inviteCodeInput.trim()) {
      setError('Digite o código do convite recebido.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const accepted = await spacesApi.acceptInvite(inviteCodeInput.trim());
      await refreshSession();
      selectSpace(accepted.space.id);
      setInviteCodeInput('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Código de convite inválido.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGenerateInvite(event: FormEvent) {
    event.preventDefault();
    if (!activeSpace) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const created = await spacesApi.createInvite(activeSpace.id, {
        role: inviteRole,
        expiresInDays: 7,
      });
      setGeneratedCode(created.code);
      setSuccessMessage('Código de convite gerado com validade de 7 dias.');
      await loadInvitesForSpace(activeSpace.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível gerar convite.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    if (!activeSpace) {
      return;
    }
    setError(null);
    try {
      await spacesApi.revokeInvite(activeSpace.id, inviteId);
      await loadInvitesForSpace(activeSpace.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível revogar convite.',
      );
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="space-modal-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <h2 id="space-modal-title" className="text-lg font-bold text-slate-900">
            Espaços e Convites
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 bg-slate-50/60 px-6 pt-2">
          <button
            type="button"
            onClick={() => handleSelectTab('create')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              tab === 'create'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="h-4 w-4" />
            Criar espaço
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('join')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              tab === 'join'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Ticket className="h-4 w-4" />
            Usar convite
          </button>
          {isOwner && activeSpace && (
            <button
              type="button"
              onClick={() => handleSelectTab('invite')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
                tab === 'invite'
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-4 w-4" />
              Convidar pessoa
            </button>
          )}
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {successMessage}
            </div>
          )}

          {tab === 'create' && (
            <form onSubmit={handleCreateSpace} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Nome do espaço
                </label>
                <input
                  type="text"
                  value={spaceName}
                  onChange={(e) => setSpaceName(e.target.value)}
                  placeholder="Ex.: Pessoal ou Casa"
                  maxLength={100}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Tipo de espaço
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSpaceType('PERSONAL')}
                    className={`rounded-xl border p-3 text-left text-sm transition ${
                      spaceType === 'PERSONAL'
                        ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Pessoal
                    <span className="mt-0.5 block text-xs font-normal text-slate-500">
                      Só seu ou gerido por você
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpaceType('SHARED')}
                    className={`rounded-xl border p-3 text-left text-sm transition ${
                      spaceType === 'SHARED'
                        ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Compartilhado
                    <span className="mt-0.5 block text-xs font-normal text-slate-500">
                      Casa, família ou casal
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Criando...' : 'Criar espaço'}
                </button>
              </div>
            </form>
          )}

          {tab === 'join' && (
            <form onSubmit={handleAcceptInvite} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Código do convite
                </label>
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value)}
                  placeholder="Cole o código recebido aqui"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Entrando...' : 'Entrar no espaço'}
                </button>
              </div>
            </form>
          )}

          {tab === 'invite' && isOwner && activeSpace && (
            <div className="space-y-5">
              <form onSubmit={handleGenerateInvite} className="space-y-3">
                <p className="text-sm text-slate-600">
                  Gerar convite para{' '}
                  <strong className="text-slate-900">{activeSpace.name}</strong>:
                </p>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Permissão da pessoa convidada
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as 'MEMBER' | 'VIEWER')
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  >
                    <option value="MEMBER">
                      Membro — pode ver, editar e marcar contas pagas
                    </option>
                    <option value="VIEWER">
                      Leitor — pode apenas visualizar contas e manuais
                    </option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Gerando...' : 'Gerar código de convite'}
                </button>
              </form>

              {generatedCode && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                  <div>
                    <p className="text-xs font-semibold uppercase text-emerald-700">
                      Código gerado
                    </p>
                    <p className="font-mono text-base font-bold text-slate-900">
                      {generatedCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(generatedCode)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              )}

              {invites.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Convites pendentes
                  </p>
                  <div className="space-y-2">
                    {invites.map((invite) => (
                      <div
                        key={invite.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-900">
                            {invite.code}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">
                            ({getSpaceRoleLabel(invite.role)})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyCode(invite.code)}
                            aria-label="Copiar código"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeInvite(invite.id)}
                            aria-label="Revogar convite"
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
