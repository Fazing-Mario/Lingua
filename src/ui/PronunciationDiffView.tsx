import {CheckCircle2, AlertCircle, Volume2} from 'lucide-react';
import type {PronunciationComparison} from '../types/language';

interface PronunciationDiffViewProps {
  result: PronunciationComparison;
  phoneticTip?: string;
  onReplayModel?: () => void;
}

export function PronunciationDiffView({
  result,
  phoneticTip,
  onReplayModel,
}: PronunciationDiffViewProps) {
  return (
    <div className="rounded-xl border border-[#E4E6EA] bg-[#FAFAF9] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {result.passed ? (
            <CheckCircle2 className="h-5 w-5 text-[#059669] shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-5 w-5 text-[#DC2626] shrink-0" aria-hidden="true" />
          )}
          <span
            className={`text-sm font-semibold ${
              result.passed ? 'text-[#059669]' : 'text-[#DC2626]'
            }`}
          >
            {result.passed ? 'Pronúncia aprovada' : 'Precisa de ajuste'}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#141619]">
            {result.accuracy}% de precisão
          </span>
        </div>

        {onReplayModel && (
          <button
            type="button"
            onClick={onReplayModel}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Ouvir novamente
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-[#64748B]">Comparação palavra por palavra</p>
        <div className="flex flex-wrap gap-1.5 leading-relaxed">
          {result.tokens.map((tok, idx) => {
            if (tok.status === 'correct') {
              return (
                <span
                  key={`${tok.expected}-${idx}`}
                  className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-sm font-medium text-[#065F46]"
                  title="Correto"
                >
                  {tok.expected}
                </span>
              );
            }
            if (tok.status === 'close') {
              return (
                <span
                  key={`${tok.expected}-${idx}`}
                  className="rounded-md bg-[#FFFBEB] px-2 py-0.5 text-sm font-medium text-[#92400E] underline decoration-dashed underline-offset-4"
                  title={`Quase exato (você disse: ${tok.spoken})`}
                >
                  {tok.expected}
                </span>
              );
            }
            if (tok.status === 'wrong') {
              return (
                <span
                  key={`${tok.expected}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-md bg-[#FEF2F2] px-2 py-0.5 text-sm font-medium text-[#991B1B]"
                  title={`Esperado: ${tok.expected} | Reconhecido: ${tok.spoken}`}
                >
                  <span className="line-through opacity-70">{tok.spoken}</span>
                  <span aria-hidden="true">→</span>
                  <span className="font-semibold">{tok.expected}</span>
                </span>
              );
            }
            if (tok.status === 'missing') {
              return (
                <span
                  key={`${tok.expected}-${idx}`}
                  className="rounded-md border border-dashed border-[#DC2626]/50 bg-[#FEF2F2]/60 px-2 py-0.5 text-sm font-medium text-[#991B1B]"
                  title="Palavra ausente na fala"
                >
                  [{tok.expected}]
                </span>
              );
            }
            return (
              <span
                key={`${tok.spoken}-${idx}`}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-sm text-slate-500 line-through"
                title="Palavra extra"
              >
                {tok.spoken}
              </span>
            );
          })}
        </div>
      </div>

      {result.spokenClean && (
        <p className="text-xs text-[#64748B]">
          Reconhecido: <span className="font-medium text-[#141619]">“{result.spokenClean}”</span>
        </p>
      )}

      <p className="text-sm text-[#334155] leading-relaxed">{result.feedbackPt}</p>

      {phoneticTip && (
        <div className="border-t border-[#E4E6EA] pt-3 text-xs text-[#475569] leading-relaxed">
          <span className="font-semibold text-[#141619]">Dica fonética: </span>
          {phoneticTip}
        </div>
      )}
    </div>
  );
}
