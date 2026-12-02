import React, { useState, useEffect } from 'react';
import {
  Camera,
  LayoutDashboard,
  FileText,
  Users,
  PlusCircle,
  CheckCircle2,
  Smartphone,
  X,
  Share,
  LogOut,
  Building2,
} from 'lucide-react';

export default function Navbar({
  activeTab,
  setActiveTab,
  onOpenNewTraining,
  user,
  companyProfile,
  isOnline,
  onLogout,
  onUpdateCompanyName,
}) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosModal, setShowIosModal] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [companyInput, setCompanyInput] = useState('');

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
      setIsStandalone(true);
    }

    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
    } else if (isIos) {
      setShowIosModal(true);
    } else {
      alert(
        'Para instalar o RegisON, toque no menu do seu navegador (três pontinhos no topo) e escolha "Instalar aplicativo" ou "Adicionar à tela inicial".'
      );
    }
  };

  const openCompanyModal = () => {
    setCompanyInput(companyProfile?.companyName || '');
    setShowCompanyModal(true);
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    if (!companyInput.trim()) return;
    if (onUpdateCompanyName) {
      await onUpdateCompanyName(companyInput.trim());
    }
    setShowCompanyModal(false);
  };

  const displayCompany =
    companyProfile?.companyName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Minha Empresa';

  const navItems = [
    { id: 'employees', label: 'Colaboradores', fullLabel: '1. Colaboradores', icon: Users },
    { id: 'dashboard', label: 'Turmas', fullLabel: '2. Treinamentos', icon: LayoutDashboard },
    { id: 'scanner', label: 'Chamada', fullLabel: '3. Fazer Chamada', icon: Camera, highlight: true },
    { id: 'reports', label: 'Relatórios', fullLabel: '4. Relatório (PDF)', icon: FileText },
  ];

  return (
    <>
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#161130] border-b border-violet-900/40 text-white shadow-xl w-full safe-area-top">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
            {/* Logo & Branding */}
            <div
              className="flex items-center gap-2 cursor-pointer shrink-0"
              onClick={() => setActiveTab('employees')}
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-violet-600 via-indigo-500 to-purple-500 flex items-center justify-center shadow-md shadow-violet-600/30 border border-violet-400/30">
                <CheckCircle2 className="w-5 h-5 text-white stroke-[2.5]" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-black text-base sm:text-xl tracking-tight text-white">
                  Regis<span className="text-violet-400">ON</span>
                </span>
                <span className="hidden sm:inline-block text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
                  APP
                </span>
              </div>
            </div>

            {/* Desktop / iPad Navigation Menu (Hidden on phones) */}
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? item.highlight
                          ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold shadow-md shadow-violet-600/30 border border-violet-400/30'
                          : 'bg-violet-950/70 text-violet-200 border border-violet-800/40'
                        : item.highlight
                        ? 'text-violet-300 hover:bg-violet-950/40'
                        : 'text-slate-300 hover:text-white hover:bg-violet-950/30'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                        item.highlight && !isActive ? 'text-violet-400' : ''
                      }`}
                    />
                    <span>{item.fullLabel}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Side Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              {/* Company / Online Status Pill */}
              <button
                type="button"
                onClick={openCompanyModal}
                title={`${displayCompany} • ${isOnline ? 'Nuvem sincronizada' : 'Modo offline'} (toque para editar nome)`}
                className="flex items-center gap-1.5 bg-violet-950/70 hover:bg-violet-900/70 border border-violet-700/40 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-violet-100 max-w-[125px] sm:max-w-[165px] transition-all"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span className="truncate">{displayCompany}</span>
              </button>

              {!isStandalone && (
                <button
                  onClick={handleInstallClick}
                  className="flex items-center gap-1 bg-violet-900/60 hover:bg-violet-800 text-violet-200 hover:text-white border border-violet-600/40 px-2 py-1.5 sm:px-2.5 rounded-xl text-xs font-bold transition-all shadow-sm shrink-0"
                  title="Instalar no celular / tela inicial"
                >
                  <Smartphone className="w-3.5 h-3.5 text-violet-400" />
                  <span className="hidden sm:inline text-xs">Baixar</span>
                </button>
              )}

              <button
                onClick={onOpenNewTraining}
                className="hidden xl:flex items-center gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold px-3 py-1.5 rounded-xl text-xs transition-all shadow-md shadow-violet-600/30 border border-violet-400/30 shrink-0"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Nova Turma</span>
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sair da conta"
                  className="flex items-center gap-1 bg-rose-950/50 hover:bg-rose-900/70 text-rose-200 hover:text-white border border-rose-700/40 px-2 py-1.5 sm:px-2.5 rounded-xl text-xs font-bold transition-all shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (Fixed at bottom on phones, like native apps!) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#161130] border-t border-violet-900/40 shadow-2xl safe-area-bottom">
        <div className="grid grid-cols-4 items-center h-16 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isHighlight = item.highlight;

            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1 transition-all ${
                  isActive ? 'text-violet-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isHighlight ? (
                  <div
                    className={`w-10 h-10 -mt-4 rounded-full flex items-center justify-center shadow-lg transition-transform ${
                      isActive
                        ? 'bg-gradient-to-tr from-violet-600 via-indigo-600 to-purple-500 text-white scale-110 shadow-violet-600/40 border-2 border-white'
                        : 'bg-violet-900 text-violet-200 border border-violet-500/40'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                ) : (
                  <Icon className={`w-5 h-5 mb-0.5 ${isActive ? 'text-violet-400' : 'text-slate-400'}`} />
                )}
                <span className={`text-[10px] mt-0.5 tracking-tight ${isHighlight ? 'font-bold text-violet-300' : ''}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Edit Company Name Modal */}
      {showCompanyModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="p-2 bg-violet-100 text-violet-700 rounded-xl">
                  <Building2 className="w-4 h-4" />
                </span>
                <h3 className="font-bold text-sm text-slate-900">Dados da Conta</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCompanyModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] text-slate-500 mb-4">
              Conectado como <strong className="text-slate-700">{user?.email}</strong> ({isOnline ? 'Online' : 'Offline'})
            </p>

            <form onSubmit={handleSaveCompany} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Empresa</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={companyInput}
                  onChange={(e) => setCompanyInput(e.target.value)}
                  placeholder="Ex: Construtora Potiguar"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCompanyModal(false)}
                  className="px-3 py-2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-bold rounded-xl shadow-sm"
                >
                  Salvar Nome
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* iOS Install Instruction Modal */}
      {showIosModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
          <div className="bg-[#161130] text-white border border-violet-500/40 rounded-3xl p-6 max-w-sm w-full shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-violet-400" />
                <h3 className="font-bold text-base text-white">Instalar no iPhone / iPad</h3>
              </div>
              <button onClick={() => setShowIosModal(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="text-xs text-violet-200 space-y-3 leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Toque no botão <strong>Compartilhar</strong> (<Share className="w-3.5 h-3.5 inline mx-1 text-violet-400" /> no Safari).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Role para baixo e selecione <strong>"Adicionar à Tela de Início"</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Toque em <strong>Adicionar</strong> no canto superior direito.
                </span>
              </li>
            </ol>

            <button
              onClick={() => setShowIosModal(false)}
              className="mt-6 w-full py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-bold rounded-xl shadow-md"
            >
              Entendido!
            </button>
          </div>
        </div>
      )}
    </>
  );
}
