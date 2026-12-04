import { CONFIG } from './config.js';
import { lottie } from './util.js';

// Faixa etária simples: idade que o atleta completa no ano da peneira.
// "Provável" porque a federação pode ajustar faixas a cada temporada.
function categoria(anoNasc) {
  const idade = CONFIG.temporadaPeneira - anoNasc;
  if (idade <= 11) return 'Sub-12';
  if (idade <= 13) return 'Sub-14';
  if (idade <= 15) return 'Sub-16';
  if (idade <= 17) return 'Sub-18';
  return null;
}

const soDigitos = (s) => String(s || '').replace(/\D/g, '');
const limpar = (s, max) => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function iniciarPeneira() {
  const form = document.getElementById('form-peneira');
  if (!form) return;
  const nasc = form.querySelector('#f-nasc');
  const dica = form.querySelector('#d-nasc');
  const status = document.getElementById('status');
  const ate = CONFIG.temporadaPeneira - 17, de = CONFIG.temporadaPeneira - 10;
  for (let a = de; a >= ate; a--) nasc.append(new Option(String(a), String(a)));
  const faixa = document.querySelector('.peneira-intro li');
  if (faixa) faixa.textContent = `Atletas nascidos entre ${ate} e ${de}, para a temporada ${CONFIG.temporadaPeneira}`;
  nasc.addEventListener('change', () => {
    const c = nasc.value && categoria(+nasc.value);
    dica.textContent = c ? `Categoria provável em ${CONFIG.temporadaPeneira}: ${c}` : 'Categoria provável: escolha o ano';
  });

  // Máscara leve de telefone brasileiro.
  const tel = form.querySelector('#f-tel');
  tel.addEventListener('input', () => {
    const d = soDigitos(tel.value).slice(0, 11);
    tel.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
  });

  const regras = [
    ['#f-atleta', '#e-atleta', (v) => (limpar(v, 80).split(' ').length >= 2 ? '' : 'Escreva nome e sobrenome do atleta.')],
    ['#f-nasc', '#e-nasc', (v) => (v && categoria(+v) ? '' : 'Escolha o ano de nascimento.')],
    ['#f-resp', '#e-resp', (v) => (limpar(v, 80).length >= 3 ? '' : 'Escreva o nome do responsável.')],
    ['#f-tel', '#e-tel', (v) => (/^\d{10,11}$/.test(soDigitos(v)) ? '' : 'Use DDD + número, por exemplo (11) 91234-5678.')],
    ['#f-ok', '#e-ok', (_, el) => (el.checked ? '' : 'É preciso a autorização do responsável para enviar.')],
  ];
  function validar() {
    let primeiro = null;
    for (const [c, e, fn] of regras) {
      const el = form.querySelector(c);
      const msg = fn(el.value, el);
      form.querySelector(e).textContent = msg;
      el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg) el.setAttribute('aria-describedby', e.slice(1)); else el.removeAttribute('aria-describedby');
      if (msg && !primeiro) primeiro = el;
    }
    return primeiro;
  }

  let enviando = false, ultimoEnvio = 0;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (enviando) return;
    const erro = validar();
    if (erro) { erro.focus(); status.textContent = 'Confira os campos marcados.'; return; }
    // Honeypot: robôs preenchem o campo escondido; finge sucesso e não envia.
    if (form.site.value) { mostrarSucesso(); return; }
    if (Date.now() - ultimoEnvio < 30000) { status.textContent = 'Aguarde alguns segundos antes de enviar de novo.'; return; }

    const dados = {
      atleta: limpar(form.atleta.value, 80),
      ano_nascimento: +form.ano_nascimento.value,
      categoria: categoria(+form.ano_nascimento.value),
      posicao: limpar(form.posicao.value, 20) || null,
      responsavel: limpar(form.responsavel.value, 80),
      whatsapp: soDigitos(form.whatsapp.value),
      observacao: limpar(form.observacao.value, 400) || null,
      consentimento: true,
    };

    enviando = true;
    const botao = form.querySelector('button[type=submit]');
    botao.disabled = true; status.textContent = 'Enviando…';
    try {
      if (CONFIG.supabaseUrl && CONFIG.supabaseAnonKey) {
        const r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/peneira_inscricoes`, {
          method: 'POST',
          headers: { apikey: CONFIG.supabaseAnonKey, Authorization: `Bearer ${CONFIG.supabaseAnonKey}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify(dados),
        });
        if (!r.ok) throw new Error(r.status === 429 || r.status === 409 ? 'limite' : 'falha');
        ultimoEnvio = Date.now();
        mostrarSucesso();
      } else if (CONFIG.whatsapp) {
        // Sem banco configurado: abre o WhatsApp do clube com a mensagem pronta (nada fica salvo no site).
        const msg = `Olá! Quero inscrever um atleta na peneira.\nAtleta: ${dados.atleta}\nNascimento: ${dados.ano_nascimento} (${dados.categoria})\nPosição: ${dados.posicao || 'não sei'}\nResponsável: ${dados.responsavel}\nWhatsApp: ${dados.whatsapp}${dados.observacao ? `\nObs.: ${dados.observacao}` : ''}`;
        window.open(`https://wa.me/${soDigitos(CONFIG.whatsapp)}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
        status.textContent = 'Abrimos o WhatsApp do clube com a mensagem pronta. É só enviar por lá.';
      } else {
        status.textContent = 'As inscrições ainda não estão abertas. Volte em breve.';
      }
    } catch (e) {
      status.textContent = e.message === 'limite'
        ? 'Já recebemos uma inscrição deste WhatsApp há pouco. Se precisar corrigir, fale com o clube.'
        : 'Não foi possível enviar agora. Verifique a conexão e tente de novo.';
    } finally {
      enviando = false; botao.disabled = false;
    }
  });

  function mostrarSucesso() {
    form.hidden = true;
    const ok = document.getElementById('sucesso');
    ok.hidden = false; ok.focus();
    lottie(ok.querySelector('.lottie-ok'), 'gol');
    form.reset();
  }
}
