import {useState} from 'react';
import {Bell, CheckCircle2, Download, Trash2, WifiOff, X} from 'lucide-react';
import {ALL_DIALOGS, ALL_LESSONS, LANGUAGES} from '../data/curriculum';
import {getDueCards} from '../storage/review';
import type {ReminderSettings, UserProgress} from '../types/language';

interface StudySettingsModalProps {
  open: boolean;
  progress: UserProgress;
  simulateOffline: boolean;
  onClose: () => void;
  onUpdateReminders: (next: ReminderSettings) => void;
  onUpdateDailyGoal: (goalXp: number) => void;
  onToggleOfflinePack: (packId: string) => void;
  onDownloadAllCurrentLanguage: () => void;
  onToggleSimulateOffline: () => void;
  onTriggerSmartNotification: (title: string, body: string) => void;
}

export function StudySettingsModal({
  open,
  progress,
  simulateOffline,
  onClose,
  onUpdateReminders,
  onUpdateDailyGoal,
  onToggleOfflinePack,
  onDownloadAllCurrentLanguage,
  onToggleSimulateOffline,
  onTriggerSmartNotification,
}: StudySettingsModalProps) {
  const [permissionState, setPermissionState] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );

  if (!open) return null;

  const currentLang = LANGUAGES[progress.selectedLanguage];
  const downloadedItems = [
    ...ALL_LESSONS.filter((l) => progress.offlinePackIds.includes(l.id)).map((l) => ({
      id: l.id,
      title: l.title,
      type: 'Lição',
      language: LANGUAGES[l.language].name,
      sizeKb: l.sizeKb,
    })),
    ...ALL_DIALOGS.filter((d) => progress.offlinePackIds.includes(d.id)).map((d) => ({
      id: d.id,
      title: d.title,
      type: 'Diálogo',
      language: LANGUAGES[d.language].name,
      sizeKb: d.sizeKb,
    })),
  ];

  const totalKb = downloadedItems.reduce((sum, item) => sum + item.sizeKb, 0);

  const buildSmartMessage = () => {
    const remaining = Math.max(0, progress.dailyGoalXp - progress.dailyXp);
    const due = getDueCards(progress.reviewCards);
    if (progress.reminders.weakPhraseReview && due.length > 0) {
      return {
        title: `${due.length} frase(s) para revisar hoje`,
        body: `Sua revisão espaçada de ${LANGUAGES[due[0].language].name} está esperando. Leva poucos minutos.`,
      };
    }
    if (progress.reminders.streakGuard && remaining > 0) {
      return {
        title: `Proteja sua ofensiva de ${Math.max(1, progress.streakDays)} dia(s)`,
        body: `Faltam apenas ${remaining} XP para bater sua meta diária em ${currentLang.name}.`,
      };
    }
    return {
      title: `Hora de praticar ${currentLang.name}`,
      body: `Faça um Desafio Rápido de 60s ou uma lição offline para manter o ritmo constante.`,
    };
  };

  const handleEnableBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onUpdateReminders({...progress.reminders, enabled: true});
      const msg = buildSmartMessage();
      onTriggerSmartNotification(msg.title, msg.body);
      return;
    }

    const perm = await window.Notification.requestPermission();
    setPermissionState(perm);
    onUpdateReminders({...progress.reminders, enabled: true});

    const msg = buildSmartMessage();
    if (perm === 'granted') {
      new window.Notification(msg.title, {body: msg.body, icon: '/pwa-192x192.png'});
    }
    onTriggerSmartNotification(msg.title, msg.body);
  };

  const handleTestReminder = () => {
    const msg = buildSmartMessage();
    if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
      new window.Notification(msg.title, {body: msg.body, icon: '/pwa-192x192.png'});
    }
    onTriggerSmartNotification(msg.title, msg.body);
  };

  const previewMsg = buildSmartMessage();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Lembretes inteligentes e estudo offline"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E4E6EA] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E4E6EA] px-6 py-4 sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-lg font-semibold text-[#141619]">
              Lembretes inteligentes e pacotes offline
            </h2>
            <p className="text-xs text-[#64748B]">
              Personalize reforços de estudo e gerencie o conteúdo salvo no dispositivo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[#64748B] hover:bg-[#F7F7F5] hover:text-[#141619]"
            aria-label="Fechar janela"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-8">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-base font-semibold text-[#141619]">
                  Sistema de notificação inteligente
                </h3>
              </div>
              <span className="text-xs text-[#64748B]">
                Permissão:{' '}
                <strong className="text-[#141619]">
                  {permissionState === 'granted'
                    ? 'Ativa no navegador'
                    : permissionState === 'denied'
                      ? 'Apenas no app'
                      : 'Pendente'}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#475569]">Horário preferido de estudo</span>
                <input
                  type="time"
                  value={progress.reminders.preferredTime}
                  onChange={(e) =>
                    onUpdateReminders({...progress.reminders, preferredTime: e.target.value})
                  }
                  className="w-full rounded-lg border border-[#E4E6EA] px-3 py-2 text-sm font-mono tabular-nums text-[#141619]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#475569]">Meta diária de XP</span>
                <select
                  value={progress.dailyGoalXp}
                  onChange={(e) => onUpdateDailyGoal(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#E4E6EA] bg-white px-3 py-2 text-sm text-[#141619]"
                >
                  <option value={30}>Leve · 30 XP / dia</option>
                  <option value={60}>Consistente · 60 XP / dia</option>
                  <option value={100}>Intensivo · 100 XP / dia</option>
                </select>
              </label>
            </div>

            <div className="space-y-2.5 text-sm text-[#334155]">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E6EA] px-4 py-3 cursor-pointer">
                <div>
                  <p className="font-medium text-[#141619]">Proteção de ofensiva</p>
                  <p className="text-xs text-[#64748B]">
                    Avisa automaticamente quando faltar pouco XP para manter sua sequência ativa.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={progress.reminders.streakGuard}
                  onChange={(e) =>
                    onUpdateReminders({...progress.reminders, streakGuard: e.target.checked})
                  }
                  className="h-4 w-4 accent-[#2563EB]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E6EA] px-4 py-3 cursor-pointer">
                <div>
                  <p className="font-medium text-[#141619]">Revisão espaçada de pronúncia</p>
                  <p className="text-xs text-[#64748B]">
                    Avisa quando há frases da revisão espaçada vencendo no dia.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={progress.reminders.weakPhraseReview}
                  onChange={(e) =>
                    onUpdateReminders({...progress.reminders, weakPhraseReview: e.target.checked})
                  }
                  className="h-4 w-4 accent-[#2563EB]"
                />
              </label>
            </div>

            <div className="rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] p-4 space-y-1">
              <p className="text-xs font-medium text-[#64748B]">
                Próximo lembrete inteligente ({progress.reminders.preferredTime})
              </p>
              <p className="text-sm font-semibold text-[#141619]">{previewMsg.title}</p>
              <p className="text-xs text-[#475569]">{previewMsg.body}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleEnableBrowserNotifications}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                {progress.reminders.enabled ? 'Atualizar e ativar lembretes' : 'Ativar notificações'}
              </button>
              <button
                type="button"
                onClick={handleTestReminder}
                className="rounded-lg border border-[#E4E6EA] bg-white px-4 py-2 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5]"
              >
                Testar lembrete agora
              </button>
            </div>
          </div>

          <div className="border-t border-[#E4E6EA] pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-base font-semibold text-[#141619]">
                  Armazenamento offline selecionado
                </h3>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#64748B]">
                {downloadedItems.length} pacote(s) · {totalKb} KB em cache
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-[#334155]">
                <WifiOff className="h-4 w-4 text-[#64748B]" />
                <span>Simular modo sem internet para testar suas lições salvas</span>
              </div>
              <button
                type="button"
                onClick={onToggleSimulateOffline}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  simulateOffline
                    ? 'bg-[#D97706] text-white hover:bg-[#B45309]'
                    : 'border border-[#E4E6EA] bg-white text-[#141619] hover:bg-[#F1F5F9]'
                }`}
              >
                {simulateOffline ? 'Desativar simulação offline' : 'Simular offline'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#64748B]">
                Pacotes salvos funcionam no avião ou metrô com síntese de voz e correção local.
              </p>
              <button
                type="button"
                onClick={onDownloadAllCurrentLanguage}
                className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
              >
                Baixar tudo de {currentLang.name}
              </button>
            </div>

            {downloadedItems.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                Nenhuma lição baixada ainda. Clique em “Baixar offline” em qualquer lição ou diálogo.
              </p>
            ) : (
              <ul className="divide-y divide-[#E4E6EA] rounded-xl border border-[#E4E6EA]">
                {downloadedItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-[#059669] shrink-0" />
                      <div>
                        <p className="font-medium text-[#141619]">{item.title}</p>
                        <p className="text-[#64748B]">
                          {item.type} · {item.language} ·{' '}
                          <span className="font-mono tabular-nums">{item.sizeKb} KB</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleOfflinePack(item.id)}
                      className="inline-flex items-center gap-1 text-[#64748B] hover:text-[#DC2626]"
                      title="Remover do cache offline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
