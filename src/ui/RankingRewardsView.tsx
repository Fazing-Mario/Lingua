import {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Flame, Gift, Shield, Trophy, Volume2} from 'lucide-react';
import {
  LANGUAGES,
  REWARD_MILESTONES,
  getDailyLeaderboard,
  getLeagueInfo,
} from '../data/curriculum';
import {speakPhrase} from '../speech/synthesis';
import {getAveragePronunciation, getDaysAgoKey} from '../storage/progress';
import type {UserProgress} from '../types/language';

interface RankingRewardsViewProps {
  progress: UserProgress;
  onUpdateDisplayName: (name: string) => void;
  onClaimReward: (rewardId: string, xp: number, grantsShield: boolean) => void;
  onJumpToPractice: () => void;
}

function getCountdownToMidnight(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, midnight.getTime() - now.getTime());
  const h = Math.floor(diffMs / 3600000);
  const m = Math.floor((diffMs % 3600000) / 60000);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export function RankingRewardsView({
  progress,
  onUpdateDisplayName,
  onClaimReward,
  onJumpToPractice,
}: RankingRewardsViewProps) {
  const [countdown, setCountdown] = useState(getCountdownToMidnight);
  const [editingName, setEditingName] = useState(progress.displayName);

  useEffect(() => {
    const interval = window.setInterval(() => setCountdown(getCountdownToMidnight()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  const league = getLeagueInfo(progress.totalXp);
  const avgPronunciation = getAveragePronunciation(progress.pronunciationScores);

  const leaderboard = useMemo(
    () =>
      getDailyLeaderboard(
        progress.dailyXp,
        progress.streakDays,
        progress.displayName,
        progress.selectedLanguage
      ),
    [progress.dailyXp, progress.streakDays, progress.displayName, progress.selectedLanguage]
  );

  const userRank = leaderboard.findIndex((entry) => entry.isCurrentUser) + 1;

  // Last 14 days consistency strip
  const last14Days = useMemo(() => {
    return Array.from({length: 14}, (_, idx) => {
      const daysAgo = 13 - idx;
      const key = getDaysAgoKey(daysAgo);
      const xp = progress.studyHistory[key] ?? 0;
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      const dayLabel = d.toLocaleDateString('pt-BR', {weekday: 'short'}).slice(0, 3);
      return {key, xp, dayLabel, isToday: daysAgo === 0};
    });
  }, [progress.studyHistory]);

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#2563EB]">
            {league.leagueName} · Reinicia em {countdown}
          </p>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141619]">
            Ranking diário e recompensas por consistência
          </h2>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateDisplayName(editingName.trim() || 'Você');
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="learner-name" className="text-xs text-[#64748B] whitespace-nowrap">
            Seu nome na liga:
          </label>
          <input
            id="learner-name"
            type="text"
            maxLength={24}
            value={editingName}
            onChange={(e) => setEditingName(e.target.value)}
            className="w-36 rounded-lg border border-[#E4E6EA] bg-white px-3 py-1.5 text-xs font-medium text-[#141619]"
          />
          <button
            type="submit"
            className="rounded-lg border border-[#E4E6EA] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5]"
          >
            Salvar
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-[#E4E6EA] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E6EA] px-6 py-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#2563EB]" />
              <h3 className="text-base font-semibold text-[#141619]">Classificação de hoje</h3>
            </div>
            <p className="text-xs text-[#64748B] font-mono tabular-nums">
              Sua posição: #{userRank} · Top 3 avançam para {league.nextLeagueName}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E6EA] text-xs font-medium text-[#64748B] bg-[#FAFAF9]">
                  <th className="py-3 pl-6 pr-3 w-14">#</th>
                  <th className="py-3 px-3">Estudante</th>
                  <th className="py-3 px-3 hidden sm:table-cell">Idiomas</th>
                  <th className="py-3 px-3 text-right">Ofensiva</th>
                  <th className="py-3 pl-3 pr-6 text-right">XP Hoje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EA] text-sm">
                {leaderboard.map((entry, idx) => {
                  const pos = idx + 1;
                  const inPromotionZone = pos <= 3;
                  return (
                    <tr
                      key={entry.id}
                      className={
                        entry.isCurrentUser ? 'bg-[#EFF6FF]/70 font-medium' : 'bg-white'
                      }
                    >
                      <td className="py-3.5 pl-6 pr-3 font-mono text-xs font-semibold tabular-nums text-[#475569]">
                        {String(pos).padStart(2, '0')}
                        {inPromotionZone ? ' ▲' : ''}
                      </td>
                      <td className="py-3.5 px-3 text-[#141619]">
                        {entry.name}
                        {entry.isCurrentUser && (
                          <span className="ml-2 text-xs font-medium text-[#2563EB]">(Você)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-[#64748B] hidden sm:table-cell">
                        {entry.focusLanguage}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                        {entry.streakDays}d
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right font-mono text-sm font-semibold tabular-nums text-[#141619]">
                        {entry.dailyXp} XP
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#141619]">Consistência (14 dias)</h3>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] font-mono tabular-nums">
                <Flame className="h-3.5 w-3.5 text-[#D97706]" />
                {progress.streakDays}d · <Shield className="h-3.5 w-3.5 text-[#2563EB]" />
                {progress.streakShields} escudo(s)
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {last14Days.map((day) => {
                const intensity =
                  day.xp >= 60
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : day.xp > 0
                      ? 'bg-[#DBEAFE] text-[#1E3A8A] border-[#BFDBFE]'
                      : 'bg-[#F7F7F5] text-[#94A3B8] border-[#E4E6EA]';
                return (
                  <div
                    key={day.key}
                    title={`${day.key}: ${day.xp} XP`}
                    className={`rounded-lg border py-2 text-center ${intensity} ${
                      day.isToday ? 'ring-2 ring-[#2563EB]/30' : ''
                    }`}
                  >
                    <p className="text-[10px] capitalize">{day.dayLabel}</p>
                    <p className="font-mono text-xs font-semibold tabular-nums mt-0.5">{day.xp}</p>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-[#64748B]">
              Recorde pessoal de ofensiva:{' '}
              <strong className="font-mono tabular-nums text-[#141619]">
                {progress.longestStreak} dias
              </strong>
              . Escudos protegem automaticamente sua sequência se você perder 1 dia.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E4E6EA] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#141619]">Frases para reforçar</h3>
              <span className="text-xs font-mono tabular-nums text-[#64748B]">
                {progress.weakPhrases.length} na fila
              </span>
            </div>

            {progress.weakPhrases.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Nenhuma frase pendente abaixo de 85% de precisão. Continue praticando pronúncia nas lições ou no Desafio Rápido.
                </p>
                <button
                  type="button"
                  onClick={onJumpToPractice}
                  className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                >
                  Ir para a trilha de voz
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E4E6EA]">
                {progress.weakPhrases.slice(0, 4).map((item) => {
                  const itemLang = LANGUAGES[item.language];
                  return (
                    <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-[#141619]">{item.targetText}</p>
                        <p className="font-mono text-xs text-[#64748B]">{item.reading}</p>
                        <p className="text-xs text-[#64748B]">
                          {itemLang.name} · Última precisão:{' '}
                          <span className="font-mono font-medium text-[#DC2626] tabular-nums">
                            {item.lastAccuracy}%
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakPhrase(item.targetText, itemLang.bcp47, {rate: 0.72})}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E4E6EA] px-2.5 py-1.5 text-xs font-medium text-[#141619] hover:bg-[#F7F7F5] shrink-0"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />
                        Ouvir
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4 text-[#2563EB]" />
          <h3 className="text-lg font-semibold text-[#141619]">Recompensas desbloqueáveis</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {REWARD_MILESTONES.map((reward) => {
            const unlocked = reward.isUnlocked({
              streakDays: progress.streakDays,
              completedLessons: progress.completedLessonIds.length,
              offlineCount: progress.offlinePackIds.length,
              avgPronunciation,
              bestSprintScore: progress.bestSprintScore,
              dailyXp: progress.dailyXp,
              dailyGoalXp: progress.dailyGoalXp,
            });
            const claimed = progress.claimedRewardIds.includes(reward.id);

            return (
              <article
                key={reward.id}
                className="rounded-2xl border border-[#E4E6EA] bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span>{reward.requirementLabel}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#2563EB]">
                      +{reward.rewardXp} XP{reward.grantsShield ? ' · +1 Escudo' : ''}
                    </span>
                  </div>
                  <h4 className="text-base font-semibold text-[#141619]">{reward.title}</h4>
                  <p className="text-xs text-[#475569] leading-relaxed">{reward.description}</p>
                </div>

                <div>
                  {claimed ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                      <CheckCircle2 className="h-4 w-4" />
                      Recompensa resgatada
                    </span>
                  ) : unlocked ? (
                    <button
                      type="button"
                      onClick={() =>
                        onClaimReward(reward.id, reward.rewardXp, Boolean(reward.grantsShield))
                      }
                      className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                    >
                      Resgatar recompensa
                    </button>
                  ) : (
                    <span className="text-xs text-[#94A3B8]">Em andamento</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
