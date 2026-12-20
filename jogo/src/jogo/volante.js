// Desenho do volante.
//
// Todo volante do jogo sai daqui, a partir da ficha que cada carro traz em
// carros.js. Nenhum é igual a outro: muda o diâmetro, a grossura do aro, o
// número e o feitio dos raios, a cor, a costura, o furo, o emblema no cubo.
//
// Quatro coisas que este desenho leva a sério, porque são o que separa um
// volante de um símbolo de volante:
//
// 1. O ARO É UM TUBO, não uma linha. Um volante de verdade é um anel de seção
//    redonda: tem face de cima iluminada, barriga na cor do couro e uma sombra
//    por baixo. Desenhamos em camadas concêntricas deslocadas — a de baixo mais
//    larga e escura, a de cima estreita e clara — e é isso que dá o volume.
//
// 2. A LUZ NÃO GIRA COM O ARO. Um aro é um sólido de revolução: quando o
//    motorista vira o volante, o aro continua exatamente igual e só os raios, o
//    cubo e a costura giram. Pintar o brilho dentro da rotação, como se fosse
//    adesivo colado no aro, é o erro que faz o volante de jogo parecer um ícone
//    rodando. Aqui o aro é pintado fora da rotação; só o que de fato gira, gira.
//
// 3. O ARO É REDONDO. O que achata o desenho na cabine é a PERSPECTIVA (o aro
//    está deitado para trás uns 25° num carro, bem mais num caminhão), e isso
//    entra como `achatamento` — não como um aro oval desenhado à mão.
//
// 4. MEDIDAS DE CARRO DE VERDADE. Volante de passeio tem ~37 cm de diâmetro e
//    aro de 3,3 a 3,8 cm de grossura; de caminhão, 45 a 50 cm e aro mais fino.
//    As fichas em carros.js seguem essa escala, e o raio do cubo (~0,3 do raio
//    do aro) é o da tampa de airbag.

import { TAU, GRAU, corTexto, tonalizar, misturarCor } from '../nucleo/matematica.js';

/**
 * Desenha um volante centrado em (x, y).
 *
 * `angulo` é a rotação em radianos — quanto o motorista virou.
 * `achatamento` é o cosseno da inclinação da coluna: 1 é visto de frente (a
 * miniatura da garagem), ~0,8 é o de um carro visto do banco, ~0,62 o de um
 * caminhão, cujo volante é quase uma mesa.
 * `destaque` de 0 a 1 acende o volante (usado quando o dedo está em cima).
 */
export function desenharVolante(ctx, ficha, {
  x, y, raio, angulo = 0, achatamento = 1, alfa = 1, destaque = 0,
}) {
  const receita = RECEITAS[ficha.estilo] || RECEITAS['tres-raios'];
  const R = raio * (ficha.raio || 1);
  const E = Math.max(1.5, R * (ficha.espessura || 0.06) * 2);

  ctx.save();
  ctx.globalAlpha = alfa;
  ctx.translate(x, y);
  ctx.scale(1, achatamento);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  pintarVolante(ctx, ficha, receita, R, E, angulo, destaque);

  ctx.restore();
}

/** Ordem de profundidade: raios no fundo, cubo em cima deles, aro na frente. */
function pintarVolante(ctx, ficha, receita, R, E, angulo, destaque) {
  const giraTudo = receita.aro !== 'redondo';   // manche e aro de fundo reto não
                                                // são de revolução: giram inteiros.
  ctx.save();
  if (giraTudo) ctx.rotate(angulo);

  ctx.save();
  if (!giraTudo) ctx.rotate(angulo);
  desenharRaios(ctx, ficha, receita, R, E);
  ctx.restore();

  desenharAro(ctx, ficha, receita, R, E, giraTudo ? 0 : angulo, destaque);

  ctx.save();
  if (!giraTudo) ctx.rotate(angulo);
  desenharCubo(ctx, ficha, receita, R, E);
  ctx.restore();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// O aro
// ---------------------------------------------------------------------------

/** O quanto uma cor já é clara, de 0 a 1. */
function luminancia(cor) {
  const r = (cor >> 16) & 255, g = (cor >> 8) & 255, b = cor & 255;
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
}

/**
 * O caminho da LINHA DO MEIO do aro — o eixo do tubo. Quem engrossa é o
 * `lineWidth` de cada camada, que é o que faz as três formas (redondo, fundo
 * reto e manche) serem o mesmo tubo com traçados diferentes.
 */
function tracarAro(ctx, forma, R, E) {
  ctx.beginPath();
  if (forma === 'fundo-reto') {
    const a = 56 * GRAU;
    ctx.arc(0, 0, R, (180 - 56) * GRAU, a + TAU);
    ctx.lineTo(-Math.cos(a) * R, Math.sin(a) * R);
  } else if (forma === 'yoke') {
    const lx = R * 0.98, ly = R * 0.74, c = R * 0.34;
    ctx.moveTo(-lx * 0.46, -ly);
    ctx.lineTo(-lx + c, -ly);
    ctx.quadraticCurveTo(-lx, -ly, -lx, -ly + c);
    ctx.lineTo(-lx, ly - c);
    ctx.quadraticCurveTo(-lx, ly, -lx + c, ly);
    ctx.lineTo(lx - c, ly);
    ctx.quadraticCurveTo(lx, ly, lx, ly - c);
    ctx.lineTo(lx, -ly + c);
    ctx.quadraticCurveTo(lx, -ly, lx - c, -ly);
    ctx.lineTo(lx * 0.46, -ly);
  } else {
    ctx.arc(0, 0, R, 0, TAU);
  }
}

/**
 * As camadas do tubo. `w` é a fração da grossura, `dy` o quanto a camada sobe
 * (é o que põe a luz na face de cima do tubo), e os três tons são a cor no alto
 * do aro, no meio e embaixo — porque a luz da cabine entra pelo para-brisa e o
 * arco de cima do volante recebe mais luz que o de baixo.
 */
const CAMADAS_DO_ARO = [
  { w: 1.00, dy: 0.13, topo: 0.50, meio: 0.38, base: 0.24 },
  { w: 0.90, dy: 0.00, topo: 1.26, meio: 0.96, base: 0.56 },
  { w: 0.48, dy: -0.17, topo: 1.68, meio: 1.24, base: 0.78 },
  { w: 0.16, dy: -0.27, topo: 2.20, meio: 1.60, base: 0.98 },
];

function desenharAro(ctx, ficha, receita, R, E, anguloDoCouro, destaque) {
  const cor = ficha.corAro;
  const ganho = 1 + destaque * 0.45;
  // Num aro CLARO — o marfim do Besouro, o creme do furgão — multiplicar a cor
  // por dois não clareia: estoura em branco e o aro vira um macarrão chapado.
  // Então o quanto se clareia depende de quão clara a cor já é; o quanto se
  // escurece, não, porque sombra em cor clara é justamente o que dá o volume.
  const suavizar = (fator) => (fator > 1 ? 1 + (fator - 1) * (1 - luminancia(cor) * 0.78) : fator);

  for (const camada of CAMADAS_DO_ARO) {
    const g = ctx.createLinearGradient(0, -R - E, 0, R + E);
    g.addColorStop(0, corTexto(tonalizar(cor, suavizar(camada.topo * ganho))));
    g.addColorStop(0.5, corTexto(tonalizar(cor, suavizar(camada.meio * ganho))));
    g.addColorStop(1, corTexto(tonalizar(cor, camada.base)));
    ctx.save();
    ctx.translate(0, camada.dy * E);
    ctx.lineWidth = Math.max(0.8, E * camada.w);
    ctx.strokeStyle = g;
    tracarAro(ctx, receita.aro, R, E);
    ctx.stroke();
    ctx.restore();
  }

  // O reflexo do para-brisa: um rasgo de luz no quarto de cima à esquerda, que
  // é por onde entra a claridade. Some devagar nas duas pontas.
  if (receita.aro === 'redondo') {
    const brilho = ctx.createLinearGradient(-R * 0.9, -R, R * 0.6, -R * 0.1);
    brilho.addColorStop(0, 'rgba(255,255,255,0)');
    brilho.addColorStop(0.42, `rgba(255,255,255,${0.52 + destaque * 0.3})`);
    brilho.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.translate(0, -E * 0.22);
    ctx.lineWidth = Math.max(0.8, E * 0.26);
    ctx.strokeStyle = brilho;
    ctx.beginPath();
    ctx.arc(0, 0, R, 198 * GRAU, 348 * GRAU);
    ctx.stroke();
    ctx.restore();
  }

  // Daqui para baixo é o acabamento do couro, e ele GIRA com o aro: a costura,
  // os furos e o calo do polegar estão presos no aro, não na luz.
  ctx.save();
  ctx.rotate(anguloDoCouro);

  if (ficha.madeira) duasFaixasDeMadeira(ctx, R, E, cor);
  if (ficha.tubular) brilhoDeTubo(ctx, R, E, cor);
  if (ficha.costura) costurar(ctx, R, E, ficha.corCostura || 0xd8cdb6, receita.aro, cor);
  if (receita.perfurado) perfurarCouro(ctx, R, E);
  if (ficha.aperto) apoiosDePolegar(ctx, R, E, cor);
  if (ficha.marcador) marcaDoTopo(ctx, R, E, ficha.corMarcador || 0xe03131);
  if (receita.manopla) desenharManopla(ctx, R, E, ficha.corDetalhe);

  ctx.restore();
}

/** Aro de madeira: duas faixas de verniz, uma clara em cima e uma escura. */
function duasFaixasDeMadeira(ctx, R, E, cor) {
  ctx.lineWidth = Math.max(0.8, E * 0.22);
  ctx.strokeStyle = corTexto(tonalizar(cor, 1.75));
  ctx.beginPath();
  ctx.arc(0, 0, R - E * 0.30, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = corTexto(tonalizar(cor, 0.42));
  ctx.beginPath();
  ctx.arc(0, 0, R + E * 0.34, 0, TAU);
  ctx.stroke();
}

/** Aro tubular: o cano tem uma linha de luz contínua, de metal pintado. */
function brilhoDeTubo(ctx, R, E, cor) {
  ctx.lineWidth = Math.max(0.8, E * 0.14);
  ctx.strokeStyle = corTexto(tonalizar(cor, 2.2));
  ctx.beginPath();
  ctx.arc(0, 0, R - E * 0.22, 196 * GRAU, 352 * GRAU);
  ctx.stroke();
  ctx.strokeStyle = corTexto(tonalizar(cor, 0.42));
  ctx.beginPath();
  ctx.arc(0, 0, R + E * 0.30, 0, TAU);
  ctx.stroke();
}

/**
 * Costura de couro: pontos em V, dois riscos por furo, correndo pelo meio do
 * aro — é assim que se costura um aro forrado, e é o detalhe que denuncia à
 * primeira olhada se o aro é de couro ou de plástico injetado.
 */
function costurar(ctx, R, E, cor, forma, corDoAro) {
  const pontos = Math.max(22, Math.round(R * 0.22));
  const inicio = forma === 'fundo-reto' ? -160 * GRAU : 0;
  const volta = forma === 'fundo-reto' ? 320 * GRAU : TAU;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.7, E * 0.055);
  // A linha de costura é puxada um quarto para a cor do aro: linha amarela
  // pura sobre couro preto vira cordão de crochê, não costura.
  ctx.strokeStyle = corTexto(misturarCor(cor, corDoAro, 0.3));
  ctx.globalAlpha = 0.62;
  for (let i = 0; i < pontos; i++) {
    const a = inicio + (i / pontos) * volta;
    const da = (volta / pontos) * 0.34;
    const dentro = R - E * 0.13;
    const fora = R + E * 0.13;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - da) * dentro, Math.sin(a - da) * dentro);
    ctx.lineTo(Math.cos(a + da) * fora, Math.sin(a + da) * fora);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - da) * fora, Math.sin(a - da) * fora);
    ctx.lineTo(Math.cos(a + da) * dentro, Math.sin(a + da) * dentro);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Couro perfurado nas pegas: duas fileiras de furinhos, só onde a mão pega. */
function perfurarCouro(ctx, R, E) {
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  for (const centro of [-140 * GRAU, -40 * GRAU]) {
    for (let i = -6; i <= 6; i++) {
      const a = centro + i * 3.6 * GRAU;
      for (const d of [-0.2, 0.2]) {
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (R + d * E), Math.sin(a) * (R + d * E), E * 0.07, 0, TAU);
        ctx.fill();
      }
    }
  }
}

/** Os calos de apoio do polegar, às dez e às duas — engrossam o aro ali. */
function apoiosDePolegar(ctx, R, E, cor) {
  for (const a of [-142 * GRAU, -38 * GRAU]) {
    ctx.save();
    ctx.rotate(a);
    const g = ctx.createLinearGradient(R - E, 0, R + E, 0);
    g.addColorStop(0, corTexto(tonalizar(cor, 1.15)));
    g.addColorStop(1, corTexto(tonalizar(cor, 0.52)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(R - E * 0.06, 0, E * 0.42, E * 0.92, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

/** A marca do centro, no alto do aro — a fita que mostra as rodas retas. */
function marcaDoTopo(ctx, R, E, cor) {
  ctx.lineWidth = E * 0.52;
  ctx.strokeStyle = corTexto(cor);
  ctx.beginPath();
  ctx.arc(0, 0, R - E * 0.2, -95 * GRAU, -85 * GRAU);
  ctx.stroke();
}

/**
 * A manopla do caminhoneiro: o punho preso no aro às dez horas, que deixa dar
 * meia volta de volante com uma mão só enquanto a outra está no câmbio.
 */
function desenharManopla(ctx, R, E, cor) {
  ctx.save();
  ctx.rotate(-132 * GRAU);
  // A braçadeira que prende no aro.
  ctx.fillStyle = corTexto(tonalizar(cor, 0.45));
  ctx.beginPath();
  ctx.ellipse(R, 0, E * 0.7, E * 0.8, 0, 0, TAU);
  ctx.fill();
  // O punho, que é uma bola de baquelite gasta de tanto girar.
  const g = ctx.createRadialGradient(R - E * 0.4, -E * 0.4, E * 0.1, R, 0, E * 1.3);
  g.addColorStop(0, corTexto(tonalizar(cor, 1.9)));
  g.addColorStop(0.55, corTexto(tonalizar(cor, 1.0)));
  g.addColorStop(1, corTexto(tonalizar(cor, 0.45)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(R, 0, E * 1.05, 0, TAU);
  ctx.fill();
  ctx.lineWidth = Math.max(0.8, E * 0.12);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Os raios
// ---------------------------------------------------------------------------

/**
 * Os raios, com volume.
 *
 * Cada raio é uma peça chata com a barriga virada para o motorista: clara no
 * meio, escura nas duas bordas. Sai do cubo e morre embaixo do aro — nunca
 * encosta no aro por cima, senão fica com cara de desenho de criança.
 */
function desenharRaios(ctx, ficha, receita, R, E) {
  const largura = R * receita.larguraRaio;
  const r0 = R * 0.17;
  const r1 = R - E * 0.35;

  for (const grau of anguloDosRaios(receita)) {
    ctx.save();
    ctx.rotate(grau * GRAU);

    // Sombra do raio no fundo do volante.
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    formaDoRaio(ctx, r0, r1 + largura * 0.1, largura * 1.06, receita.tipoRaio, largura * 0.22);
    ctx.fill();

    const g = ctx.createLinearGradient(0, -largura * 0.62, 0, largura * 0.62);
    g.addColorStop(0, corTexto(tonalizar(ficha.corRaio, 0.46)));
    g.addColorStop(0.34, corTexto(tonalizar(ficha.corRaio, 1.42)));
    g.addColorStop(0.62, corTexto(tonalizar(ficha.corRaio, 0.98)));
    g.addColorStop(1, corTexto(tonalizar(ficha.corRaio, 0.40)));
    ctx.fillStyle = g;
    ctx.beginPath();
    formaDoRaio(ctx, r0, r1, largura, receita.tipoRaio, 0);
    ctx.fill();

    // O fio de luz na quina de cima: um raio sem isto parece papel recortado.
    ctx.strokeStyle = corTexto(tonalizar(ficha.corRaio, 1.9));
    ctx.lineWidth = Math.max(0.7, largura * 0.07);
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(r0 * 0.9, -largura * 0.44);
    ctx.lineTo(r1 * 0.96, -largura * 0.3);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (receita.vazado) vazarRaio(ctx, r0, r1, largura, receita.vazado);
    if (ficha.furos) furarRaio(ctx, r0, r1, largura);
    ctx.restore();
  }
}

/**
 * Onde ficam os raios, em graus, com 0 à direita e 90 apontando para baixo.
 *
 * Volante de verdade NÃO tem os raios espalhados em partes iguais: o de três
 * raios, que é o de quase todo carro, tem dois deitados nas laterais e um só
 * para baixo — a abertura de cima fica livre justamente para o motorista ler o
 * painel por ali. Dividir 360° por três punha um raio em pé na frente do
 * velocímetro, que é coisa que não existe em carro nenhum.
 */
function anguloDosRaios(receita) {
  if (receita.angulos) return receita.angulos;
  const n = receita.raios;
  const de = receita.de || 0;
  return Array.from({ length: n }, (_, i) => de + (i * 360) / n);
}

/** O recorte do raio. `barra` é reta; `chapa` abre na ponta; `leque` abre muito. */
function formaDoRaio(ctx, r0, r1, largura, tipo, desvio) {
  const base = largura * (tipo === 'leque' ? 0.46 : 0.58);
  const ponta = largura * (tipo === 'barra' ? 0.46 : tipo === 'leque' ? 0.86 : 0.62);
  const y = desvio;
  ctx.moveTo(r0, -base + y);
  ctx.quadraticCurveTo((r0 + r1) / 2, -ponta * 0.86 + y, r1, -ponta + y);
  ctx.lineTo(r1, ponta + y);
  ctx.quadraticCurveTo((r0 + r1) / 2, ponta * 0.86 + y, r0, base + y);
  ctx.closePath();
}

/** Rasgos de fresa no raio — o volante de acessório dos anos setenta. */
function vazarRaio(ctx, r0, r1, largura, quantos) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (let i = 0; i < quantos; i++) {
    const t = (i + 1) / (quantos + 1);
    const d = r0 + (r1 - r0) * t;
    ctx.beginPath();
    ctx.ellipse(d, 0, (r1 - r0) * 0.14, largura * 0.2, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = Math.max(0.6, largura * 0.035);
  for (let i = 0; i < quantos; i++) {
    const t = (i + 1) / (quantos + 1);
    const d = r0 + (r1 - r0) * t;
    ctx.beginPath();
    ctx.ellipse(d, -largura * 0.02, (r1 - r0) * 0.14, largura * 0.2, 0, Math.PI, TAU);
    ctx.stroke();
  }
}

/** Furos de broca em fileira, do volante de buggy e do de ônibus. */
function furarRaio(ctx, r0, r1, largura) {
  for (const t of [0.34, 0.54, 0.74]) {
    const d = r0 + (r1 - r0) * t;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(d, 0, largura * 0.17, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = Math.max(0.6, largura * 0.035);
    ctx.beginPath();
    ctx.arc(d, -largura * 0.015, largura * 0.17, Math.PI, TAU);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// O cubo
// ---------------------------------------------------------------------------

/**
 * O cubo.
 *
 * Em carro novo é a tampa do airbag: um quadrado de cantos muito redondos, com
 * o sulco da costura por onde ele rasga e o emblema no meio. Em carro velho é
 * um prato de metal com o anel da buzina. Em perua é a pastilha atravessada.
 */
function desenharCubo(ctx, ficha, receita, R, E) {
  // O cubo é a TAMPA DO AIRBAG, não um prato: num volante de verdade ela mede
  // perto de um quarto do raio do aro. Maior que isso engole os raios e vira um
  // ovo no meio do volante.
  const r = R * (receita.cubo === 'airbag' ? 0.27 : 0.235);

  // A sombra que o cubo joga nos raios — é ela que o descola do fundo.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(r * 0.06, r * 0.14, r * 1.07, r * 1.07, 0, 0, TAU);
  ctx.fill();

  if (receita.cubo === 'pastilha') return desenharPastilha(ctx, ficha, R, r);

  if (receita.anelBuzina) {
    // O anel cromado da buzina, por fora do cubo, no volante antigo.
    ctx.lineWidth = r * 0.16;
    ctx.strokeStyle = corTexto(tonalizar(ficha.corDetalhe, 1.45));
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.35, 196 * GRAU, 344 * GRAU);
    ctx.stroke();
    ctx.lineWidth = r * 0.05;
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.stroke();
  }

  const g = ctx.createRadialGradient(-r * 0.38, -r * 0.46, r * 0.08, 0, 0, r * 1.25);
  g.addColorStop(0, corTexto(tonalizar(ficha.corCubo, 1.55)));
  g.addColorStop(0.5, corTexto(tonalizar(ficha.corCubo, 1.05)));
  g.addColorStop(1, corTexto(tonalizar(ficha.corCubo, 0.45)));
  ctx.fillStyle = g;
  ctx.beginPath();
  if (receita.cubo === 'airbag') cantoRedondo(ctx, -r, -r * 0.88, r * 2, r * 1.76, r * 0.62);
  else ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();

  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.stroke();

  // O sulco da tampa do airbag, por onde ela abre.
  if (receita.cubo === 'airbag') {
    ctx.lineWidth = Math.max(0.8, r * 0.035);
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    cantoRedondo(ctx, -r * 0.8, -r * 0.68, r * 1.6, r * 1.36, r * 0.46);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.74, -r * 0.2);
    ctx.lineTo(r * 0.74, -r * 0.2);
    ctx.stroke();
  }

  emblemaEmRelevo(ctx, ficha.emblema, r * 0.42, ficha.corDetalhe);
}

/** A barra de buzina atravessada no meio — a cara dos carros de família. */
function desenharPastilha(ctx, ficha, R, r) {
  const largura = R * 0.98, altura = R * 0.34;
  const g = ctx.createLinearGradient(0, -altura / 2, 0, altura / 2);
  g.addColorStop(0, corTexto(tonalizar(ficha.corCubo, 1.75)));
  g.addColorStop(0.45, corTexto(tonalizar(ficha.corCubo, 1.08)));
  g.addColorStop(1, corTexto(tonalizar(ficha.corCubo, 0.6)));
  ctx.fillStyle = g;
  ctx.beginPath();
  cantoRedondo(ctx, -largura / 2, -altura / 2, largura, altura, altura * 0.44);
  ctx.fill();
  ctx.lineWidth = Math.max(1, R * 0.012);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.stroke();
  ctx.save();
  ctx.translate(-largura * 0.3, 0);
  emblemaEmRelevo(ctx, ficha.emblema, altura * 0.3, ficha.corDetalhe);
  ctx.restore();
}

/** O emblema, duas vezes: uma escura deslocada e uma clara por cima. */
function emblemaEmRelevo(ctx, tipo, r, cor) {
  ctx.save();
  ctx.translate(0, r * 0.1);
  desenharEmblema(ctx, tipo, r, 0x000000, 0.45);
  ctx.restore();
  desenharEmblema(ctx, tipo, r, cor, 1);
}

/** Retângulo de cantos redondos, centrado onde você mandar. */
function cantoRedondo(ctx, x, y, largura, altura, raio) {
  const r = Math.min(raio, largura / 2, altura / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + largura - r, y);
  ctx.quadraticCurveTo(x + largura, y, x + largura, y + r);
  ctx.lineTo(x + largura, y + altura - r);
  ctx.quadraticCurveTo(x + largura, y + altura, x + largura - r, y + altura);
  ctx.lineTo(x + r, y + altura);
  ctx.quadraticCurveTo(x, y + altura, x, y + altura - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// As receitas: o que cada volante do catálogo tem de seu
// ---------------------------------------------------------------------------

const RECEITAS = {
  // Fusca: aro fino de marfim, dois raios deitados e o anel cromado da buzina.
  classico: { aro: 'redondo', angulos: [180, 0], larguraRaio: 0.115, tipoRaio: 'barra', cubo: 'disco', anelBuzina: true },
  // Popular: plástico preto, três raios de fábrica — dois deitados e um embaixo.
  'tres-raios': { aro: 'redondo', angulos: [184, -4, 90], larguraRaio: 0.165, tipoRaio: 'chapa', cubo: 'airbag' },
  // Sedã: aro de madeira envernizada e quatro raios finos de metal.
  'quatro-raios': { aro: 'redondo', angulos: [180, 0, 90, 270], larguraRaio: 0.10, tipoRaio: 'barra', cubo: 'disco' },
  // Picape: couro grosso costurado e raios largos de trabalho.
  'off-road': { aro: 'redondo', angulos: [188, -8, 90], larguraRaio: 0.22, tipoRaio: 'leque', cubo: 'airbag', perfurado: true },
  // Esportivo: fundo chato, camurça costurada, marca vermelha no topo.
  esportivo: { aro: 'fundo-reto', angulos: [172, 8, 90], larguraRaio: 0.19, tipoRaio: 'chapa', cubo: 'airbag', perfurado: true },
  // Furgão: prato grande e fino de ônibus, cinco raios vazados.
  onibus: { aro: 'redondo', raios: 5, de: -90, larguraRaio: 0.085, tipoRaio: 'barra', cubo: 'disco' },
  // Buggy: tubo amarelo de verdade, quatro raios furados em X.
  duplo: { aro: 'redondo', angulos: [45, 135, 225, 315], larguraRaio: 0.12, tipoRaio: 'barra', cubo: 'disco' },
  // Perua: dois raios para baixo e a pastilha da buzina atravessada.
  pastilha: { aro: 'redondo', angulos: [56, 124], larguraRaio: 0.085, tipoRaio: 'barra', cubo: 'pastilha' },
  // Cupê: prato fundo, aro de couro e os raios rasgados em fenda.
  fenda: { aro: 'redondo', angulos: [180, 0, 90], larguraRaio: 0.26, tipoRaio: 'leque', cubo: 'disco', vazado: 2, anelBuzina: true },
  // Caminhão: prato grande, dois raios de ponta a ponta e a manopla no aro.
  manopla: { aro: 'redondo', angulos: [180, 0], larguraRaio: 0.17, tipoRaio: 'chapa', cubo: 'disco', manopla: true },
  // Elétrico: manche. Nem é um círculo — tem barra em cima e fundo reto.
  yoke: { aro: 'yoke', angulos: [180, 0], larguraRaio: 0.16, tipoRaio: 'chapa', cubo: 'airbag' },
};

// ---------------------------------------------------------------------------
// Emblemas
// ---------------------------------------------------------------------------

function desenharEmblema(ctx, tipo, r, cor, alfa = 1) {
  ctx.save();
  ctx.globalAlpha = alfa;
  ctx.fillStyle = corTexto(cor);
  ctx.strokeStyle = corTexto(cor);
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.lineJoin = 'round';

  switch (tipo) {
    case 'besouro': // uma casquinha com duas antenas
      ctx.beginPath();
      ctx.ellipse(0, r * 0.12, r * 0.78, r * 0.6, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.42); ctx.lineTo(-r * 0.62, -r * 0.92);
      ctx.moveTo(r * 0.3, -r * 0.42); ctx.lineTo(r * 0.62, -r * 0.92);
      ctx.stroke();
      break;
    case 'milho':
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.42, r * 0.85, 0, 0, TAU);
      ctx.fill();
      break;
    case 'escudo':
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.8, -r * 0.45);
      ctx.lineTo(r * 0.55, r * 0.85);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.55, r * 0.85);
      ctx.lineTo(-r * 0.8, -r * 0.45);
      ctx.closePath();
      ctx.fill();
      break;
    case 'chifre':
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.1);
      ctx.quadraticCurveTo(-r * 0.5, -r * 0.95, 0, -r * 0.3);
      ctx.quadraticCurveTo(r * 0.5, -r * 0.95, r, -r * 0.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.35, r * 0.34, 0, TAU);
      ctx.fill();
      break;
    case 'raio':
      ctx.beginPath();
      ctx.moveTo(r * 0.28, -r);
      ctx.lineTo(-r * 0.52, r * 0.16);
      ctx.lineTo(r * 0.02, r * 0.16);
      ctx.lineTo(-r * 0.24, r);
      ctx.lineTo(r * 0.6, -r * 0.2);
      ctx.lineTo(r * 0.04, -r * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    case 'pao':
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * 0.92, r * 0.5, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = corTexto(0x000000);
      ctx.globalAlpha = alfa * 0.35;
      for (const d of [-0.4, 0, 0.4]) {
        ctx.beginPath();
        ctx.moveTo(d * r - r * 0.16, -r * 0.16);
        ctx.lineTo(d * r + r * 0.16, r * 0.1);
        ctx.stroke();
      }
      break;
    case 'duna':
      ctx.beginPath();
      ctx.moveTo(-r, r * 0.5);
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.7, r * 0.2, r * 0.2);
      ctx.quadraticCurveTo(r * 0.6, r * 0.6, r, -r * 0.1);
      ctx.lineTo(r, r * 0.6);
      ctx.lineTo(-r, r * 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    case 'estrela':
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const d = i % 2 ? r * 0.42 : r;
        const px = Math.cos(a) * d, py = Math.sin(a) * d;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    case 'chama':
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.quadraticCurveTo(-r * 0.95, r * 0.15, -r * 0.30, -r * 0.35);
      ctx.quadraticCurveTo(-r * 0.36, -r * 0.05, -r * 0.05, -r * 0.2);
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.72, r * 0.30, -r);
      ctx.quadraticCurveTo(r * 0.14, -r * 0.3, r * 0.52, -r * 0.42);
      ctx.quadraticCurveTo(r * 0.92, r * 0.2, 0, r);
      ctx.fill();
      break;
    case 'engrenagem':
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(-r * 0.16, -r, r * 0.32, r * 0.42);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    case 'onda':
    default:
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const px = -r + t * 2 * r;
        const py = Math.sin(t * Math.PI * 2) * r * 0.45;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** Miniatura para a garagem: o volante sozinho, de frente, sem contexto. */
export function miniaturaVolante(ficha, tamanho = 96) {
  const c = document.createElement('canvas');
  c.width = tamanho;
  c.height = tamanho;
  const ctx = c.getContext('2d');
  desenharVolante(ctx, ficha, { x: tamanho / 2, y: tamanho / 2, raio: tamanho * 0.40 });
  return c;
}

/**
 * O quanto o volante deste carro aparece achatado visto do banco.
 *
 * É o cosseno da inclinação da coluna de direção. Em carro de passeio a coluna
 * está uns 25° deitada; em caminhão e ônibus o volante é quase uma mesa, 50° ou
 * mais — por isso o do Boiadeira aparece bem mais oval que o do Pipoca. Sai da
 * própria ficha, para não precisar de uma lista à parte.
 */
export function achatamentoDoVolante(ficha) {
  const deitado = ficha.estilo === 'onibus' || ficha.estilo === 'manopla';
  const inclinacao = deitado ? 48 : ficha.estilo === 'esportivo' ? 20 : 26;
  return Math.cos(inclinacao * GRAU);
}
