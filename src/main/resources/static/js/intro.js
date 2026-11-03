/**
 * PAFANNY — intro.js (par do css/intro.css)
 * Abertura curta na primeira visita da sessão. Carregado com async no <head>: não atrasa o
 * carregamento. Se a página já tiver sido pintada quando ele rodar, a intro não aparece (nunca
 * mostra o site e depois o cobre). O intro.css vem como preload e só é aplicado quando há intro.
 *
 *   ?intro=a  assinatura e cortina      ?intro=b  coração que abraça
 *   ?intro=c  seda que se desdobra      ?intro=0  sem intro
 *   (com a letra no endereço a intro aparece sempre, para comparar)
 *
 * Não aparece: sem JS, com prefers-reduced-motion, sem sessionStorage, em links para uma
 * seção (#catalogo, #/pijamas/...) ou depois da primeira vez na sessão.
 * Pula com o botão "Pular", clique/toque em qualquer lugar, ESC (ou qualquer tecla) e rolagem.
 * Apagar este arquivo e o intro.css devolve o site como era.
 */
(() => {
  const PADRAO = 'a';           // conceito usado sem ?intro= no endereço
  const CONCEITOS = ['a', 'b', 'c'];
  const CHAVE = 'pafanny-intro-vista';
  const DURACAO = { a: 2450, b: 2450, c: 2450 }; // total, com a saída (máx. 2,5 s)
  const SAIDA = { a: 1650, b: 1600, c: 1600 };   // quando a saída começa

  const raiz = document.documentElement;
  let pedido = null;
  try { pedido = new URLSearchParams(location.search).get('intro'); } catch (e) { /* endereço estranho: segue sem pedido */ }
  if (pedido === '0') return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const forcado = CONCEITOS.includes(pedido);
  const conceito = forcado ? pedido : PADRAO;
  // O site já apareceu na tela? Então é tarde para a intro (e a visita não conta como vista).
  // Com ?intro=a|b|c (modo de comparação) ela aparece mesmo assim.
  try {
    if (!forcado && performance.getEntriesByName('first-contentful-paint').length) return;
  } catch (e) { /* sem a API: segue */ }
  if (!forcado) {
    if (location.hash.length > 1) return; // chegou por um link para uma seção ou peça
    try {
      if (sessionStorage.getItem(CHAVE)) return;
      sessionStorage.setItem(CHAVE, '1');
    } catch (e) { return; } // sem sessionStorage não dá para garantir "uma vez só": melhor não mostrar
  }

  let tela = null;
  let terminou = false;
  const timers = [];
  const animacoes = []; // as do recorte em coração (Web Animations), canceladas ao pular

  /** Tira tudo da intro. Seguro de chamar mais de uma vez. */
  function limpar() {
    terminou = true;
    timers.forEach(clearTimeout);
    raiz.classList.remove('fx-intro-veu', 'fx-intro-espera');
    removerOuvintes();
    if (tela) {
      // Foco estava no "Pular": volta para o início da página (o próximo Tab cai no "Pular para o catálogo").
      if (tela.contains(document.activeElement)) document.activeElement.blur();
      tela.remove();
      tela = null;
    }
    if (base) base.remove();
  }
  // Rede de segurança: aconteça o que acontecer, em 4 s não sobra nada da intro.
  setTimeout(limpar, 4000);

  // Véu (cobre a página até a intro ser montada; some sozinho em 3 s mesmo se o JS parar) e pausa
  // das animações de entrada do hero (a foto continua visível: o LCP não muda). Ficam aqui, e não
  // no intro.css, porque precisam valer antes do primeiro quadro.
  const base = document.createElement('style');
  base.textContent =
    '@keyframes fxIntroSeguranca{to{opacity:0;visibility:hidden}}' +
    'html.fx-intro-veu::before{content:"";position:fixed;inset:0;z-index:2000;background:#FFF8F0;pointer-events:none;animation:fxIntroSeguranca .4s ease 3s forwards}' +
    'html.fx-intro-espera .hero :is(.hero__copy,.hero__copy *,.hero__figure,.hero__figure img,.fx-decor),' +
    'html.fx-intro-espera .hero :is(.hero__copy *,.fx-decor)::after{animation-play-state:paused!important}';
  document.head.appendChild(base);
  raiz.classList.add('fx-intro-veu', 'fx-intro-espera');

  // Aplica o intro.css (baixado em paralelo pelo <link rel="preload"> do HTML, com ?v=hash).
  const pre = document.querySelector('link[rel="preload"][href*="/css/intro.css"]');
  const folha = document.createElement('link');
  folha.rel = 'stylesheet';
  folha.href = pre ? pre.href : '/css/intro.css';
  let cssPronto = false;
  folha.onload = () => { cssPronto = true; montar(); };
  folha.onerror = () => limpar();
  document.head.appendChild(folha);
  // Rede lenta: se a intro não estiver na tela em 1,2 s, desiste (melhor o site que um véu vazio).
  setTimeout(() => { if (!tela) limpar(); }, 1200);

  const CORACAO = 'M24 40C24 40 8 30.5 8 18.5C8 12.7 12.5 8 18 8C20.6 8 22.7 9.4 24 11.4C25.3 9.4 27.4 8 30 8C35.5 8 40 12.7 40 18.5C40 30.5 24 40 24 40Z';
  const svgCoracao = (classe, preenchido) =>
    `<svg class="fx-intro-tela__marca ${classe}" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="${CORACAO}" ${preenchido
      ? 'fill="url(#fx-intro-ouro)"'
      : 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"'}/></svg>`;
  const GRADIENTE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs><linearGradient id="fx-intro-ouro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E7CE84"/><stop offset=".55" stop-color="#D4AF37"/><stop offset="1" stop-color="#B8952C"/></linearGradient></defs></svg>';
  const LEMA = '<p class="fx-intro-tela__lema">O amor mora em cada detalhe.</p>';

  const CONTEUDO = {
    a: `<div class="fx-intro-tela__painel fx-intro-tela__painel--esq"></div><div class="fx-intro-tela__painel fx-intro-tela__painel--dir"></div>
        <div class="fx-intro-tela__centro">
          <span class="fx-intro-tela__nome"><span class="fx-intro-tela__traco">PAFANNY</span><span class="fx-intro-tela__cheio">PAFANNY</span></span>
          <span class="fx-intro-tela__fio"></span>${LEMA}
        </div>`,
    b: `<div class="fx-intro-tela__capa"><div class="fx-intro-tela__fundo"></div>${GRADIENTE}
        <div class="fx-intro-tela__centro">
          <span class="fx-intro-tela__coracao">${svgCoracao('fx-intro-tela__marca--cheio', true)}${svgCoracao('fx-intro-tela__marca--traco', false)}</span>
          <span class="fx-intro-tela__nome">PAFANNY</span>
        </div></div><div class="fx-intro-tela__aro"></div>`,
    c: `<div class="fx-intro-tela__seda"></div>
        <div class="fx-intro-tela__centro">
          <span class="fx-intro-tela__logo">${svgCoracao('', false)}</span>
          <span class="fx-intro-tela__nome">PAFANNY</span>${LEMA}
        </div>`
  };

  /** Abertura em forma de coração (conceito B): a tela ganha um recorte que cresce do centro. */
  function abrirCoracao(duracao) {
    if (!tela.animate || !CSS.supports('clip-path', 'path(evenodd, "M0 0H1V1Z")')) return false;
    const L = innerWidth, A = innerHeight;
    // O recorte nasce exatamente sobre o coração desenhado (caixa 48x48 do SVG, centro em 24,24).
    const r = tela.querySelector('.fx-intro-tela__coracao').getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, inicial = r.width / 48;
    // Coordenadas do caminho alternam x, y: cada uma é escalada em torno do centro.
    const coracao = s => {
      let ordem = 0;
      return CORACAO.replace(/-?\d+(\.\d+)?/g, n => {
        const v = parseFloat(n) - 24;
        return ((ordem++ % 2 === 0 ? cx : cy) + v * s).toFixed(1);
      });
    };
    const caminho = s => `path(evenodd, "M0 0H${L}V${A}H0Z ${coracao(s)}")`;
    // Aro dourado de ~3px: a área entre um coração um pouco maior e o recorte.
    const aro = s => `path(evenodd, "${coracao(s + 3 / 16)} ${coracao(s)}")`;
    const inicio = inicial * .9;
    const final = Math.hypot(L, A) / 32 * 2.6; // grande o bastante para o coração cobrir os cantos
    const tempo = { duration: duracao, easing: 'cubic-bezier(.55, 0, .25, 1)', fill: 'forwards' };
    // A capa (fundo + conteúdo) ocupa a tela inteira: as coordenadas do recorte são as da tela.
    animacoes.push(tela.querySelector('.fx-intro-tela__capa').animate([{ clipPath: caminho(inicio) }, { clipPath: caminho(final) }], tempo));
    const anel = tela.querySelector('.fx-intro-tela__aro');
    animacoes.push(anel.animate([{ clipPath: aro(inicio) }, { clipPath: aro(final) }], tempo),
      anel.animate([{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }], tempo));
    return true;
  }

  function sair() {
    if (terminou || !tela) return;
    raiz.classList.remove('fx-intro-espera'); // o hero começa a entrar enquanto a intro se abre
    tela.classList.add('fx-intro-tela--saindo');
    if (conceito === 'b' && !abrirCoracao(DURACAO.b - SAIDA.b)) tela.classList.add('fx-intro-tela--sem-recorte');
    timers.push(setTimeout(limpar, DURACAO[conceito] - SAIDA[conceito]));
  }

  function pular() {
    if (terminou || !tela) return;
    timers.forEach(clearTimeout);
    raiz.classList.remove('fx-intro-espera');
    animacoes.forEach(a => a.cancel());
    tela.classList.add('fx-intro-tela--pulando');
    timers.push(setTimeout(limpar, 360));
  }

  // Qualquer tecla pula. Enter/Espaço no "Pular" viram o clique dele; o Tab segue normalmente para a
  // página (a intro é o 1º elemento do <body>: o próximo foco é o "Pular para o catálogo").
  const aoTeclar = e => {
    if (e.target === botaoPular() && (e.key === 'Enter' || e.key === ' ')) return;
    pular();
  };
  const botaoPular = () => tela && tela.querySelector('.fx-intro-tela__pular');
  const ouvintes = [['keydown', aoTeclar], ['wheel', pular], ['touchmove', pular]];
  function removerOuvintes() { ouvintes.forEach(([ev, fn]) => removeEventListener(ev, fn)); }

  function montar() {
    if (terminou || tela || !cssPronto || document.readyState === 'loading') return;
    try {
      tela = document.createElement('div');
      tela.className = `fx-intro-tela fx-intro-tela--${conceito}`;
      tela.innerHTML = `${CONTEUDO[conceito]}<button type="button" class="fx-intro-tela__pular" aria-label="Pular a introdução">Pular</button>`;
      document.body.prepend(tela);
      raiz.classList.remove('fx-intro-veu'); // a tela da intro já cobre a página
      tela.addEventListener('click', pular);
      const botao = botaoPular();
      botao.addEventListener('focusout', () => setTimeout(() => { if (tela && !tela.contains(document.activeElement)) pular(); }));
      botao.focus({ preventScroll: true });
      ouvintes.forEach(([ev, fn]) => addEventListener(ev, fn, { passive: true }));
      timers.push(setTimeout(sair, SAIDA[conceito]));
    } catch (e) {
      limpar();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar, { once: true });
  else montar();
})();
