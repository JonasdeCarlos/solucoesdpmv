import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { type PontoDiaCalculado } from '@/types/ponto';

interface Props {
  diasCalculados: PontoDiaCalculado[];
}

const dd = (dia: number) => String(dia).padStart(2, '0');

/** Lista de conferência antes do fechamento: nunca bloqueia, só aponta os dias a revisar. */
const PontoConferencia: React.FC<Props> = ({ diasCalculados }) => {
  const incompletos = diasCalculados.filter(d => d.batidaIncompleta);
  const comAviso = diasCalculados.filter(d => (d.alertas?.length ?? 0) > 0 || d.foraDeOrdem);
  if (comAviso.length === 0) return null;

  return (
    <Card className="border-amber-300">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          Conferência antes do fechamento
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {incompletos.length > 0 && (
          <p className="rounded-md bg-amber-100 dark:bg-amber-900/30 p-2 font-medium">
            Batida incompleta nos dias: {incompletos.map(d => dd(d.dia)).join(', ')}. Revise antes de fechar o mês.
          </p>
        )}
        <ul className="grid gap-1 md:grid-cols-2 text-xs">
          {comAviso.map(d => (
            <li key={d.dia}>
              <b>Dia {dd(d.dia)}:</b>{' '}
              {[
                ...(d.alertas ?? []),
                ...(d.foraDeOrdem ? [`batidas fora de ordem, considerado ${(d.batidasOrdenadas ?? []).filter(Boolean).join(' · ')}`] : []),
              ].join('; ')}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Os horários digitados não são alterados: a ordem cronológica é aplicada no cálculo, no PDF e na impressão.</p>
      </CardContent>
    </Card>
  );
};

export default PontoConferencia;
