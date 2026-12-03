import {useState} from 'react';
import {Download, WifiOff} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        Instalar app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EA] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Instalar no iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-4 shadow-xl">
              <h3 className="text-lg font-semibold text-[#141619]">Instalar no iPhone / iPad</h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                <br />
                2. Role para baixo e selecione <strong>Adicionar à Tela de Início</strong> para estudar também no modo offline.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-[#2563EB] py-2 text-sm font-medium text-white hover:bg-[#1D4ED8]"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

interface OfflineIndicatorProps {
  isOnline: boolean;
  isSimulated: boolean;
  onExitSimulation?: () => void;
}

export function OfflineIndicator({
  isOnline,
  isSimulated,
  onExitSimulation,
}: OfflineIndicatorProps) {
  if (isOnline && !isSimulated) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-4 z-40 flex items-center gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#141619] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-4 w-4 text-[#FBBF24] shrink-0" />
      <span>
        {isSimulated
          ? 'Modo offline simulado — usando pacotes salvos.'
          : 'Sem internet — suas lições baixadas continuam disponíveis.'}
      </span>
      {isSimulated && onExitSimulation && (
        <button
          type="button"
          onClick={onExitSimulation}
          className="underline text-[#93C5FD] hover:text-white whitespace-nowrap"
        >
          Voltar online
        </button>
      )}
    </div>
  );
}
