import React from 'react';
import { Lock, Shield, HeartHandshake, Truck, RefreshCw } from 'lucide-react';
import { SyncState } from '../types.ts';

interface FooterProps {
  onOpenAdmin: () => void;
  syncState: SyncState;
  whatsappNumber: string;
  onTriggerSync?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenAdmin,
  syncState,
  whatsappNumber,
  onTriggerSync,
}) => {
  const currentYear = new Date().getFullYear();
  const cleanNumber = whatsappNumber.replace(/\D/g, '');
  const message = encodeURIComponent(
    'Olá! Gostaria de falar com o atendimento da WH Store.'
  );
  const whatsappHref = `https://wa.me/${cleanNumber}?text=${message}`;

  return (
    <footer className="bg-black text-neutral-300 border-t border-neutral-900">
      {/* Trust Badges in Minimal Monochrome */}
      <div className="border-b border-neutral-900 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center sm:text-left">
            <div className="flex items-center gap-3.5 justify-center sm:justify-start">
              <div className="w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center shrink-0 border border-neutral-800">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs sm:text-sm">
                  Prata 925 Legítima
                </h4>
                <p className="text-[11px] text-neutral-400 font-light">
                  Garantia de autenticidade e qualidade.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 justify-center sm:justify-start">
              <div className="w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center shrink-0 border border-neutral-800">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs sm:text-sm">
                  Atendimento WhatsApp
                </h4>
                <p className="text-[11px] text-neutral-400 font-light">
                  Atendimento ágil para tirar dúvidas e fechar pedidos.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 justify-center sm:justify-start">
              <div className="w-10 h-10 rounded-full bg-neutral-900 text-white flex items-center justify-center shrink-0 border border-neutral-800">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-xs sm:text-sm">
                  Envio Cuidadoso
                </h4>
                <p className="text-[11px] text-neutral-400 font-light">
                  Embalagens protegidas e feitas com carinho.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          {/* Brand Logo & Name */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full overflow-hidden bg-white border border-neutral-800 shrink-0 flex items-center justify-center">
              <img
                src="/assets/aistudio/5107554909632009650_8997856a.jpg"
                alt="WH Store"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-125"
              />
            </div>
            <div>
              <span className="font-serif font-bold text-white tracking-widest text-base uppercase">
                WH STORE
              </span>
              <p className="text-[10px] text-neutral-400 uppercase tracking-widest">
                Joias &amp; Acessórios
              </p>
            </div>
          </div>

          {/* Links & WhatsApp */}
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-neutral-400">
            <a href="#catalogo" className="hover:text-white transition-colors">
              Catálogo
            </a>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Falar no WhatsApp
            </a>
            <span className="text-neutral-700 hidden sm:inline">•</span>

            {/* Sync Button (Substitui o antigo 'Supabase Ativo') */}
            <button
              type="button"
              onClick={onTriggerSync}
              title={
                syncState === 'supabase_connected'
                  ? 'Conectado ao Supabase PostgreSQL — clique para sincronizar'
                  : syncState === 'supabase_syncing'
                    ? 'Sincronizando com Supabase...'
                    : syncState === 'connected'
                      ? 'Conectado ao Cloud DB — clique para sincronizar'
                      : syncState === 'syncing'
                        ? 'Sincronizando...'
                        : 'Modo Local (Cache Seguro) — clique para tentar sincronizar'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 cursor-pointer transition-colors"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  syncState === 'supabase_connected'
                    ? 'bg-emerald-500'
                    : syncState === 'connected'
                      ? 'bg-white'
                      : syncState === 'supabase_syncing' || syncState === 'syncing'
                        ? 'bg-neutral-400'
                        : 'bg-neutral-500'
                }`}
              />
              <span className="font-mono">
                {syncState === 'supabase_connected'
                  ? 'Supabase'
                  : syncState === 'supabase_syncing'
                    ? 'Sync...'
                    : syncState === 'connected'
                      ? 'Online'
                      : syncState === 'syncing'
                        ? 'Sync...'
                        : 'Local'}
              </span>
              {onTriggerSync && (
                <RefreshCw
                  className={`w-3 h-3 text-neutral-400 ${
                    syncState === 'syncing' || syncState === 'supabase_syncing'
                      ? 'animate-spin'
                      : ''
                  }`}
                />
              )}
            </button>
          </div>

          {/* Discreet Admin Lock -> Opens new Admin Panel */}
          <div>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] text-neutral-400 hover:text-white bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 transition-colors cursor-pointer"
              title="Painel Administrativo"
            >
              <Lock className="w-3 h-3 text-neutral-400" />
              <span>Lojista</span>
            </button>
          </div>
        </div>

        {/* Copyright */}
        <div className="mt-8 pt-5 border-t border-neutral-900 text-center text-[11px] text-neutral-500 font-light flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© {currentYear} WH Store — Joias &amp; Acessórios. Todos os direitos reservados.</p>
          <p className="text-neutral-500">Catálogo e-commerce mobile-first</p>
        </div>
      </div>
    </footer>
  );
};
