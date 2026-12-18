type CargoWord = {
  nome?: string; cbo?: string; area?: string; nivel?: string;
  descricao_sumaria?: string; atividades?: string[];
  requisitos?: { escolaridade?: string; experiencia?: string; competencias?: string[] };
};

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]!));
const inline = (text: string) => escapeHtml(text)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/__(.+?)__/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>');

function paragraphs(text: string): string {
  let html = ''; let list = '';
  const closeList = () => { if (list) { html += `</${list}>`; list = ''; } };
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const item = line.match(/^\s*(?:[-*•]\s+|\d+[.)]\s+)(.+)$/);
    if (item) {
      const type = /^\s*\d/.test(line) ? 'ol' : 'ul';
      if (list !== type) { closeList(); html += `<${type}>`; list = type; }
      html += `<li style="margin-bottom:4pt">${inline(item[1])}</li>`;
    } else {
      closeList();
      const heading = line.match(/^#{1,6}\s+(.+)$/);
      if (heading) html += `<h3 style="font-size:12pt;margin:12pt 0 6pt">${inline(heading[1])}</h3>`;
      else if (line.trim()) html += `<p style="margin:0 0 8pt;line-height:1.4">${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

export function montarCargoWord(cargo: CargoWord, empresa?: string) {
  const plain: string[] = ['DESCRIÇÃO DE CARGO', cargo.nome || ''];
  let body = `<h1 style="font-size:18pt;margin:0 0 8pt">Descrição de Cargo</h1><h2 style="font-size:14pt;margin:0 0 12pt">${escapeHtml(cargo.nome || '')}</h2>`;
  const field = (label: string, value?: string) => {
    if (!value?.trim()) return;
    plain.push(`${label}: ${value}`);
    body += `<p style="margin:0 0 6pt"><strong>${escapeHtml(label)}:</strong> ${inline(value)}</p>`;
  };
  field('Empresa', empresa); field('CBO', cargo.cbo); field('Área / Departamento', cargo.area);
  const niveis: Record<string, string> = { operacional: 'Operacional', tecnico: 'Técnico', analista: 'Analista', especialista: 'Especialista', gestao: 'Gestão', diretoria: 'Diretoria' };
  field('Nível', niveis[cargo.nivel || ''] || cargo.nivel);
  const section = (title: string, text: string) => {
    if (!text.trim()) return;
    plain.push('', title, text);
    body += `<h2 style="font-size:13pt;margin:16pt 0 8pt">${escapeHtml(title)}</h2>${paragraphs(text)}`;
  };
  section('Descrição sumária', cargo.descricao_sumaria || '');
  section('Atividades', (cargo.atividades || []).filter(a => a.trim()).map(a => /^\s*(?:[-*•]\s+|\d+[.)]\s+)/.test(a) ? a : `• ${a}`).join('\n'));
  const req = cargo.requisitos || {};
  if (req.escolaridade || req.experiencia || req.competencias?.length) {
    plain.push('', 'Requisitos');
    body += '<h2 style="font-size:13pt;margin:16pt 0 8pt">Requisitos</h2>';
    field('Escolaridade', req.escolaridade); field('Experiência', req.experiencia);
    section('Competências', (req.competencias || []).map(c => `• ${c}`).join('\n'));
  }
  return {
    text: plain.filter((v, i) => v || i > 1).join('\n'),
    html: `<html><head><meta charset="utf-8"></head><body><div style="font-family:Arial,sans-serif;font-size:11pt;color:#000000">${body}</div></body></html>`,
  };
}

/** Copy both formats locally; never degrade a Word copy silently to plain text. */
export async function copiarCargoWord(cargo: CargoWord, empresa?: string): Promise<boolean> {
  const { html, text } = montarCargoWord(cargo, empresa);
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })]);
      return true;
    }
  } catch { /* Try the synchronous rich-text copy event in older browsers. */ }
  const previousFocus = document.activeElement as HTMLElement | null;
  const selection = window.getSelection();
  const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange()) : [];
  const container = document.createElement('div');
  container.textContent = text;
  container.style.cssText = 'position:fixed;left:-10000px;top:0;white-space:pre-wrap';
  document.body.appendChild(container);
  let copied = false;
  const onCopy = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/html', html);
    event.clipboardData.setData('text/plain', text);
    event.preventDefault(); copied = true;
  };
  document.addEventListener('copy', onCopy);
  try {
    const range = document.createRange(); range.selectNodeContents(container);
    selection?.removeAllRanges(); selection?.addRange(range);
    return document.execCommand('copy') && copied;
  } catch { return false; }
  finally {
    document.removeEventListener('copy', onCopy); container.remove();
    previousFocus?.focus({ preventScroll: true });
    selection?.removeAllRanges(); ranges.forEach(range => selection?.addRange(range));
  }
}