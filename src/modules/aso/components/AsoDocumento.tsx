import { forwardRef } from 'react';
import logoFallback from '@/assets/logo-monte-verde.png';
import type { AsoSolicitacao } from '../types';
import { formatarData, mascaraCnpj, mascaraCpf, TIPO_EXAME_LABEL } from '../utils';
import '../aso.css';

interface Props {
  solicitacao: AsoSolicitacao;
  logoUrl: string;
}

function dataExtenso(value: string) {
  const data = new Date(`${value}T12:00:00`);
  return Number.isNaN(data.getTime()) ? '' : data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
}

function mesAno(value: string) {
  const data = new Date(`${value}T12:00:00`);
  if (Number.isNaN(data.getTime())) return '';
  const mes = data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)}/${data.getFullYear()}`;
}

// Remove margens brancas/transparentes da logo para ela ocupar o cabeçalho.
function recortarMargens(img: HTMLImageElement) {
  if (img.dataset.recortada) return;
  try {
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] > 20 && (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235)) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0 || (x1 - x0 > w * 0.95 && y1 - y0 > h * 0.95)) { img.dataset.recortada = '1'; return; }
    const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    const cw = Math.min(w, x1 + pad) - x0, ch = Math.min(h, y1 + pad) - y0;
    const out = document.createElement('canvas'); out.width = cw; out.height = ch;
    out.getContext('2d')!.drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
    img.dataset.recortada = '1';
    img.src = out.toDataURL('image/png');
  } catch { /* imagem sem CORS: mantém original */ }
}

const AsoDocumento = forwardRef<HTMLDivElement, Props>(({ solicitacao: s, logoUrl }, ref) => {
  const empresa = s.empresa_snapshot || ({} as AsoSolicitacao['empresa_snapshot']);
  const endereco = [empresa.endereco, [empresa.municipio, empresa.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ');
  const rg = [s.trabalhador_rg, s.trabalhador_rg_orgao].filter(Boolean).join(' ') || '—';
  return (
    <div className="aso-document" ref={ref}>
      <div className="aso-band" /><div className="aso-thread" />
      <div className="aso-wrap">
        <header className="aso-header">
          <img src={logoUrl || logoFallback} alt="Monte Verde Contabilidade" crossOrigin="anonymous" onError={e => {
            const img = e.currentTarget;
            if (img.getAttribute('src') !== logoFallback) img.src = logoFallback;
          }} onLoad={e => recortarMargens(e.currentTarget)} />
          <div className="aso-htxt">
            <div className="aso-kicker">ENCAMINHAMENTO</div>
            <h1>Exame Médico Ocupacional</h1>
            <div className="aso-sub">Informações gerais para a clínica</div>
            <div className="aso-sub"><b>Depto. Pessoal</b> · {mesAno(s.data_emissao)}</div>
          </div>
        </header>

        <div className="aso-intro">
          <p>A <b>Monte Verde Contabilidade</b>, responsável pelo Departamento Pessoal da empresa identificada abaixo, encaminha o(a) trabalhador(a) para a realização do <b>exame médico ocupacional</b> especificado ao lado, nos termos do art. 168 da CLT e da NR-7. Solicitamos a emissão do <b>Atestado de Saúde Ocupacional (ASO)</b>, com a conclusão sobre a aptidão para a função indicada.</p>
          <div className="aso-pill"><small>TIPO DE EXAME</small><b>{TIPO_EXAME_LABEL[s.tipo_exame]}</b></div>
        </div>

        {empresa.data_exame && <div className="aso-exam-date">DATAR EXAME: {formatarData(empresa.data_exame)}</div>}

        <section className="aso-sec">
          <div className="aso-stitle"><span />DADOS DO TRABALHADOR</div>
          <div className="aso-grid">
            <div className="aso-card aso-full"><div className="aso-lbl">NOME</div><div className="aso-val">{s.trabalhador_nome.toUpperCase()}</div></div>
            <div className="aso-card aso-full"><div className="aso-lbl">{s.cbo ? `CARGO · CBO ${s.cbo}` : 'CARGO'}</div><div className="aso-val">{s.cargo_nome.toUpperCase()}</div></div>
          </div>
          <div className="aso-grid3">
            <div className="aso-card"><div className="aso-lbl">DATA DE NASCIMENTO</div><div className="aso-val">{formatarData(s.trabalhador_nascimento)}</div></div>
            <div className="aso-card"><div className="aso-lbl">RG</div><div className="aso-val">{rg}</div></div>
            <div className="aso-card"><div className="aso-lbl">CPF</div><div className="aso-val">{mascaraCpf(s.trabalhador_cpf)}</div></div>
          </div>
        </section>

        <section className="aso-sec aso-dark">
          <div className="aso-stitle"><span />DADOS DA EMPRESA</div>
          <div className="aso-grid">
            <div className="aso-card aso-full"><div className="aso-lbl">RAZÃO SOCIAL</div><div className="aso-val">{empresa.razao_social}</div></div>
            <div className="aso-card"><div className="aso-lbl">CNPJ</div><div className="aso-val">{mascaraCnpj(empresa.cnpj || '') || '—'}</div></div>
            <div className="aso-card"><div className="aso-lbl">ENDEREÇO</div><div className="aso-val">{endereco || '—'}</div></div>
            <div className="aso-card aso-full"><div className="aso-lbl">ATIVIDADE ECONÔMICA · CNAE {empresa.cnae_principal || '—'}</div><div className="aso-val aso-reg">{empresa.cnae_descricao || '—'}</div></div>
          </div>
        </section>
      </div>

      <div className="aso-sign">
        <div className="aso-date">{s.local_emissao}, {dataExtenso(s.data_emissao)}</div>
        <div className="aso-line" />
        <div className="aso-sname">{s.trabalhador_nome.toUpperCase()}</div>
        <div className="aso-srole">Trabalhador(a)</div>
      </div>

      <footer className="aso-footer">
        <span><b>MONTE VERDE CONTABILIDADE S/S LTDA</b> · CNPJ 09.250.785/0001-25 · CRC/MG 007275</span>
        <span>Departamento Pessoal</span>
      </footer>
      <div className="aso-band" />
    </div>
  );
});

AsoDocumento.displayName = 'AsoDocumento';
export default AsoDocumento;
