import type { Metadata } from 'next';
import { AuthSpaceProvider } from '@/contexts/AuthSpaceContext';
import './globals.css';

export const metadata: Metadata = {
  title: 'Financeiro — Gestão Pessoal e Compartilhada',
  description:
    'Controle financeiro pessoal e compartilhado com agenda de vencimentos e manuais de pagamento.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900 flex flex-col">
        <AuthSpaceProvider>{children}</AuthSpaceProvider>
      </body>
    </html>
  );
}
