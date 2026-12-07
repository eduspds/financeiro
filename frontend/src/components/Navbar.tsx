'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  CalendarDays,
  CreditCard,
  Eye,
  LayoutDashboard,
  LogOut,
  Wallet,
} from 'lucide-react';
import { SpaceSelector } from '@/components/SpaceSelector';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';
import { getSpaceRoleLabel } from '@/lib/format';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, myRole, activeSpace, simpleView, toggleSimpleView, logout } =
    useAuthSpace();

  async function handleLogout() {
    await logout();
    router.replace('/login');
  }

  const navItems = [
    {
      href: '/',
      label: 'Visão Geral',
      icon: LayoutDashboard,
      hideInSimple: false,
    },
    {
      href: '/agenda',
      label: 'Calendário',
      icon: CalendarDays,
      hideInSimple: false,
    },
    {
      href: '/movimentacoes',
      label: 'Movimentações',
      icon: ArrowLeftRight,
      hideInSimple: true,
    },
    {
      href: '/contas',
      label: 'Contas & Cartões',
      icon: CreditCard,
      hideInSimple: true,
    },
  ].filter((item) => !(simpleView && item.hideInSimple));

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 whitespace-nowrap sm:px-6">
        {/* Esquerda: Marca + Espaço */}
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 text-base font-bold tracking-tight text-slate-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Wallet className="h-5 w-5" />
            </span>
            <span className="hidden sm:inline">Financeiro</span>
          </Link>

          <SpaceSelector />
        </div>

        {/* Centro: Navegação principal */}
        <nav
          aria-label="Navegação principal"
          className="hidden items-center gap-1 md:flex"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Direita: Visão Simples + Usuário + Sair */}
        <div className="flex shrink-0 items-center gap-2">
          {activeSpace && (
            <button
              type="button"
              onClick={toggleSimpleView}
              aria-pressed={simpleView}
              title="Alternar entre visão enxuta e visão completa"
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition sm:px-3 ${
                simpleView
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Eye className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Visão Simples</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] uppercase ${
                  simpleView
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {simpleView ? 'On' : 'Off'}
              </span>
            </button>
          )}

          {user && (
            <div className="flex items-center gap-2 border-l border-slate-200 pl-2">
              <span
                title={
                  myRole
                    ? `${user.name} (${getSpaceRoleLabel(myRole)})`
                    : user.name
                }
                className="hidden max-w-32 truncate text-sm font-medium text-slate-700 lg:inline"
              >
                {user.name}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                title="Sair"
                aria-label="Sair"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 sm:px-3"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Navegação compacta apenas para mobile (< md) */}
      <nav
        aria-label="Navegação mobile"
        className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-1.5 md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
