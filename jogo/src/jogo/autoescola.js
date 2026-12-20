// A AUTOESCOLA.
//
// Não é mais um modo de placar: é um EXAME. Você faz as etapas na ordem, como
// num exame de rua de verdade, e o que conta não é quanto ponto você fez — é
// quantas faltas você cometeu. Os três outros modos perguntam "quanto?"; este
// pergunta "você sabe dirigir?".
//
// A régua é a da prova prática brasileira (Resolução 789 do Contran):
//
//   falta eliminatória   reprova na hora, não importa o resto
//   falta grave          3 pontos
//   falta média          2 pontos
//   falta leve           1 ponto
//
// Passa quem termina o exame com NO MÁXIMO 3 pontos. Uma grave ainda passa;
// duas, não. É apertado de propósito: exame frouxo não ensina nada, e o ponto
// deste modo é ensinar a dirigir dentro do jogo — devagar, olhando o espelho,
// sem subir na calçada.
//
// As etapas são uma lista de objetos com um `andar` cada. Quem toca o exame
// para frente é `andarAutoescola`, que roda a etapa atual e, por fora dela, o
// `vigiar` — a parte que não dorme nunca: calçada, batida, velocidade, motor
// morto. Dá para cometer falta no meio da baliza, que é como é na vida.

import { entre, limitar, distanciaPlana } from '../nucleo/matematica.js';
import { dentroDe, encaixe } from './colisao.js';
import * as modelos from '../motor/modelos.js';

/** As quatro gravidades e o que cada uma custa. */
export const GRAVIDADES = {
  eliminatoria: { pontos: 99, rotulo: 'eliminatória', cor: '#ff4b3a' },
  grave: { pontos: 3, rotulo: 'grave', cor: '#ff8b3a' },
  media: { pontos: 2, rotulo: 'média', cor: '#e8c33a' },
  leve: { pontos: 1, rotulo: 'leve', cor: '#7fd1ff' },
};

/** Passa quem termina com no máximo isto. */
export const LIMITE_DE_PONTOS = 3;

/** O limite de velocidade do exame, em km/h. */
const LIMITE_KMH = 40;

/** Quanto tempo o carro tem que ficar parado para uma parada contar. */
const PARADA_FIRME = 0.8;

// ---------------------------------------------------------------------------
// MONTAGEM
// ---------------------------------------------------------------------------

/**
 * O exame inteiro é montado sobre UMA rua.
 *
 * Não é preguiça: é o desenho de uma pista de exame de verdade, que é um
 * corredor com as provas uma depois da outra. Assim a pessoa nunca se perde
 * procurando onde é a próxima etapa, e a seta da bússola sempre aponta para
 * frente. O percurso, que é a única parte que sai dali, volta para o mesmo
 * corredor no fim.
 */
export function montarAutoescola(missao, sortear, modeloCarro) {
  const mundo = missao.mundo;
  const ficha = modeloCarro.ficha;

  // A rua mais comprida que houver, para as etapas caberem em fila.
  let via = mundo.vias[0];
  for (const v of mundo.vias) if (v.ate - v.de > via.ate - via.de) via = v;

  // Eixo da rua: `u` corre ao longo dela, `n` atravessa.
  const u = via.eixo === 'x' ? { x: 1, z: 0 } : { x: 0, z: 1 };
  const n = via.eixo === 'x' ? { x: 0, z: 1 } : { x: 1, z: 0 };
  // Um ângulo de carro que anda no sentido +u. frente(a) = (-sen a, -cos a).
  const anguloDaVia = via.eixo === 'x' ? -Math.PI / 2 : Math.PI;
  const lado = sortear() > 0.5 ? 1 : -1;        // de que lado fica o meio-fio
  const meioFio = (via.largura / 2 - 1.5) * lado;

  // `ao` é quanto se andou ao longo da rua; `atravessado`, quanto se saiu do
  // eixo dela para o lado. Toda marca do exame é posta assim.
  const em = (ao, atravessado) => (via.eixo === 'x'
    ? { x: ao, z: via.centro + atravessado }
    : { x: via.centro + atravessado, z: ao });

  const inicio = via.de + 26;
  missao.via = { via, u, n, anguloDaVia, lado, meioFio, em };

  // --- as marcas no chão, em fila ------------------------------------------
  // As três são `vagas` do mundo porque é assim que o mapa as pinta no chão.
  // Cada uma leva a sua tinta: o exame diz "pare na marca AZUL", e sem cor
  // diferente a pessoa teria três retângulos verdes iguais na mesma rua.
  const marcaDeParada = {
    ...em(inicio + 38, meioFio * 0.35),
    angulo: anguloDaVia,
    largura: ficha.largura + 1.6,
    comprimento: ficha.comprimento + 2.2,
    tipo: 'parada', alvo: true, tinta: 'azul',
  };
  mundo.vagas.push(marcaDeParada);

  // A baliza: uma caixa junto ao meio-fio com cones nos quatro cantos, do
  // tamanho que o Contran manda — o comprimento do carro mais 80%.
  const vagaBaliza = {
    ...em(inicio + 74, meioFio),
    angulo: anguloDaVia,
    largura: ficha.largura + 0.9,
    comprimento: ficha.comprimento * 1.8,
    tipo: 'baliza',
    alvo: true, tinta: 'verde',
  };
  mundo.vagas.push(vagaBaliza);
  const cones = [];
  for (const ao of [-1, 1]) {
    for (const atravessado of [-1, 1]) {
      const c = em(
        (via.eixo === 'x' ? vagaBaliza.x : vagaBaliza.z) + ao * vagaBaliza.comprimento / 2,
        meioFio + atravessado * vagaBaliza.largura / 2,
      );
      cones.push(porCone(mundo, c.x, c.z));
    }
  }

  // A marca final: encostar junto ao meio-fio, depois do percurso.
  const marcaFinal = {
    ...em(inicio + 112, meioFio),
    angulo: anguloDaVia,
    largura: ficha.largura + 1.1,
    comprimento: ficha.comprimento + 1.8,
    tipo: 'final', alvo: true, tinta: 'laranja',
  };
  mundo.vagas.push(marcaFinal);

  missao.marcas = [marcaDeParada, marcaFinal];
  missao.cones = cones;
  missao.vagaBaliza = vagaBaliza;

  // --- o percurso ----------------------------------------------------------
  // Quatro pontos pelas outras ruas, voltando para o corredor do exame. É o
  // único pedaço em que a pessoa dirige solta, e é onde o vigia pega mais.
  const outras = mundo.vias.filter((v) => v !== via);
  const voltas = [];
  for (let i = 0; i < Math.min(2, outras.length); i++) {
    const outra = outras[i];
    voltas.push({
      x: outra.eixo === 'x' ? entre(sortear, outra.de + 20, outra.ate - 20) : outra.centro,
      z: outra.eixo === 'x' ? outra.centro : entre(sortear, outra.de + 20, outra.ate - 20),
      raio: 6.5,
    });
  }
  voltas.push({ ...em(inicio + 96, meioFio * 0.3), raio: 7 });
  missao.percurso = voltas;

  // --- de onde se parte ----------------------------------------------------
  mundo.inicio = { ...em(inicio, meioFio), angulo: anguloDaVia };

  // --- as etapas -----------------------------------------------------------
  missao.etapas = montarEtapas(marcaDeParada, vagaBaliza, voltas, marcaFinal);
  missao.etapa = 0;
  missao.faltas = [];
  missao.pontosDeFalta = 0;
  missao.vigia = {
    batidas: 0, acimaDoLimite: false, foraDaPista: 0,
    morreu: false, patinou: 0, maoAndando: 0,
  };
  missao.medidor = { rotulo: 'faltas', valor: 1 };
  // O painel mostra a placa de limite e a contagem de pontos a partir daqui: o
  // examinador cobra as duas coisas, então as duas ficam à vista.
  missao.limiteKmh = LIMITE_KMH;
  missao.limiteDePontos = LIMITE_DE_PONTOS;
  missao.tempoLimite = 300;
  return missao;
}

function porCone(mundo, x, z) {
  const colisor = {
    x, z, guinada: 0,
    largura: 0.45, comprimento: 0.45, altura: 0.6,
    solido: true, derrubavel: true, derrubado: false,
  };
  mundo.colisores.push(colisor);
  mundo.props.push({
    tipo: 'cone', malha: modelos.cone(), x, z, guinada: 0, raio: 0.5, colisor,
  });
  return colisor;
}

// ---------------------------------------------------------------------------
// AS ETAPAS
// ---------------------------------------------------------------------------

function montarEtapas(marcaDeParada, vagaBaliza, percurso, marcaFinal) {
  return [
    {
      id: 'cinto',
      titulo: 'Preparação',
      instrucao: 'Afivele o cinto antes de qualquer coisa.',
      botao: 'AFIVELAR O CINTO',
      andar(partida, missao) {
        if (!partida.exameTocado) return false;
        missao.cintoPosto = true;
        return true;
      },
    },
    {
      id: 'partida',
      titulo: 'Dar a partida',
      instrucao: 'Ponha a alavanca em D e solte o freio de mão.',
      andar(partida, missao) {
        const emD = partida.cambioPosicao === 'D';
        const soltou = !partida.comandosDoQuadro.mao;
        missao.aviso = emD
          ? (soltou ? null : 'solte o freio de mão')
          : 'ponha em D';
        return emD && soltou;
      },
    },
    {
      id: 'parada',
      titulo: 'Arrancada e parada',
      instrucao: 'Siga em frente e pare dentro da marca AZUL.',
      alvo: marcaDeParada,
      andar(partida, missao, dt) {
        const carro = partida.carro;
        const dentro = dentroDe(carro, marcaDeParada);
        const parado = Math.abs(carro.vx) < 0.25;
        return segurar(missao, dentro && parado, dt, dentro
          ? 'pare o carro aqui'
          : null);
      },
      // Passar reto da marca é falta grave: é "não parar onde o examinador
      // mandou", que na prova é não obedecer à sinalização.
      vigiar(partida, missao) {
        if (missao.passouDaMarca) return;
        const adiante = aoLongo(missao, partida.carro, marcaDeParada);
        if (adiante > marcaDeParada.comprimento / 2 + 7) {
          missao.passouDaMarca = true;
          anotar(missao, 'grave', 'passou da marca de parada');
        }
      },
    },
    {
      id: 'baliza',
      titulo: 'Baliza',
      instrucao: 'Entre de ré na baliza VERDE, pare, e confirme pondo em N.',
      alvo: vagaBaliza,
      andar(partida, missao, dt) {
        const carro = partida.carro;
        const medida = encaixe(carro, vagaBaliza);
        missao.medidorBaliza = medida.fracao;
        const dentro = dentroDe(carro, vagaBaliza) && medida.alinhamento > 0.5;
        const parado = Math.abs(carro.vx) < 0.25;
        // Confirmar é PÔR EM N, que é o gesto de quem acabou a manobra. O
        // exame só aceita com o carro inteiro dentro e alinhado — senão
        // bastava parar em qualquer lugar e mexer na alavanca.
        if (!dentro) { missao.aviso = null; return false; }
        if (!parado) { missao.aviso = 'encaixou — pare o carro'; return false; }
        if (partida.cambioPosicao !== 'N') {
          missao.aviso = 'ponha em N para confirmar a baliza';
          return false;
        }
        missao.notaDaBaliza = medida.alinhamento;
        return true;
      },
    },
    {
      id: 'percurso',
      titulo: 'Percurso',
      instrucao: `Siga os pontos marcados sem passar de ${LIMITE_KMH} km/h.`,
      andar(partida, missao) {
        const carro = partida.carro;
        const i = missao.indicePercurso || 0;
        const ponto = percurso[i];
        if (!ponto) return true;
        if (distanciaPlana(carro.x, carro.z, ponto.x, ponto.z) < ponto.raio) {
          missao.indicePercurso = i + 1;
          return missao.indicePercurso >= percurso.length;
        }
        return false;
      },
      alvoAtual(missao) {
        return percurso[missao.indicePercurso || 0] || null;
      },
    },
    {
      id: 'encostar',
      titulo: 'Encostar e desligar',
      instrucao: 'Encoste na marca LARANJA e ponha a alavanca em P.',
      alvo: marcaFinal,
      andar(partida, missao, dt) {
        const carro = partida.carro;
        const dentro = dentroDe(carro, marcaFinal);
        const parado = Math.abs(carro.vx) < 0.25;
        if (!dentro) { missao.aviso = null; return false; }
        if (!parado) { missao.aviso = 'pare o carro'; return false; }
        if (partida.cambioPosicao !== 'P') {
          missao.aviso = 'ponha em P para encerrar o exame';
          return false;
        }
        return segurar(missao, true, dt, null);
      },
    },
  ];
}

/** Segura uma condição por `PARADA_FIRME` segundos antes de dar por feita. */
function segurar(missao, condicao, dt, aviso) {
  if (!condicao) { missao.segurando = 0; missao.aviso = aviso; return false; }
  missao.segurando = (missao.segurando || 0) + dt;
  const falta = PARADA_FIRME - missao.segurando;
  missao.aviso = falta > 0.05 ? `segure… ${falta.toFixed(1)}s` : null;
  if (missao.segurando < PARADA_FIRME) return false;
  missao.segurando = 0;
  return true;
}

/** Quanto o carro já passou de uma marca, ao longo da rua, em metros. */
function aoLongo(missao, carro, marca) {
  const u = missao.via.u;
  const frente = { x: -Math.sin(marca.angulo), z: -Math.cos(marca.angulo) };
  const sinal = frente.x * u.x + frente.z * u.z >= 0 ? 1 : -1;
  return ((carro.x - marca.x) * u.x + (carro.z - marca.z) * u.z) * sinal;
}

// ---------------------------------------------------------------------------
// O EXAME ANDANDO
// ---------------------------------------------------------------------------

export function andarAutoescola(partida, missao, dt) {
  const carro = partida.carro;
  missao.tempoRestante = missao.tempoLimite - partida.tempo;
  if (missao.tempoRestante <= 0) return reprovar(missao, 'O tempo do exame acabou.');

  if (missao.ultimaFalta) {
    missao.ultimaFalta.restante -= dt;
    if (missao.ultimaFalta.restante <= 0) missao.ultimaFalta = null;
  }

  const etapa = missao.etapas[missao.etapa];
  if (!etapa) return null;

  // O vigia roda SEMPRE, inclusive no meio de uma etapa. Falta cometida na
  // baliza é falta igual — não existe trecho em que o examinador fecha os olhos.
  vigiar(partida, missao, dt);
  if (etapa.vigiar) etapa.vigiar(partida, missao, dt);
  if (missao.falhou) return { tipo: 'derrota', motivo: missao.motivo };

  missao.instrucao = `${missao.etapa + 1}/${missao.etapas.length} · ${etapa.instrucao}`;
  missao.botao = etapa.botao && !missao.falhou ? etapa.botao : null;
  missao.progresso = missao.etapa / missao.etapas.length;
  missao.medidor.valor = limitar(1 - missao.pontosDeFalta / (LIMITE_DE_PONTOS + 1), 0, 1);

  if (etapa.andar(partida, missao, dt)) {
    missao.etapa++;
    missao.segurando = 0;
    missao.aviso = null;
    missao.botao = null;
    if (missao.etapa >= missao.etapas.length) {
      const passou = missao.pontosDeFalta <= LIMITE_DE_PONTOS;
      missao.concluida = passou;
      missao.falhou = !passou;
      missao.motivo = passou
        ? 'Aprovado no exame.'
        : `Reprovado: ${missao.pontosDeFalta} pontos em faltas.`;
      return { tipo: passou ? 'vitoria' : 'derrota', motivo: missao.motivo };
    }
    return { tipo: 'etapa', etapa: missao.etapas[missao.etapa].titulo };
  }
  return null;
}

/**
 * O examinador.
 *
 * Tudo o que ele vê é cronometrado ou com trava, porque senão uma roda meio
 * metro na calçada durante três quadros vira três faltas eliminatórias. Cada
 * falta só conta uma vez por ocorrência: sai da calçada e sobe de novo, aí sim
 * é outra.
 */
function vigiar(partida, missao, dt) {
  const carro = partida.carro;
  const v = missao.vigia;
  const andando = Math.abs(carro.vx) > 0.6;

  // Bater. Um cone derrubado é grave; lataria em lataria é eliminatória.
  if (partida.estatisticas.batidas > v.batidas) {
    v.batidas = partida.estatisticas.batidas;
    const forte = carro.forcaImpacto > 2.2;
    if (forte) anotar(missao, 'eliminatoria', 'bateu o carro');
    else anotar(missao, 'grave', 'encostou em obstáculo');
  }
  const derrubados = missao.cones.filter((c) => c.derrubado).length;
  if (derrubados > (v.cones || 0)) {
    v.cones = derrubados;
    anotar(missao, 'grave', 'derrubou um cone da baliza');
  }

  // Subir na calçada. Meio segundo de tolerância: a roda raspa o meio-fio o
  // tempo todo numa baliza bem feita, e raspar não é subir.
  const piso = partida.piso;
  if (andando && (piso === 'calcada' || piso === 'grama')) {
    v.foraDaPista += dt;
    if (v.foraDaPista > 0.5 && !v.subiu) {
      v.subiu = true;
      anotar(missao, 'eliminatoria', 'subiu na calçada');
    }
  } else {
    v.foraDaPista = 0;
    v.subiu = false;
  }

  // Passar do limite.
  const kmh = Math.abs(carro.vx) * 3.6;
  if (kmh > LIMITE_KMH + 4) {
    if (!v.acimaDoLimite) {
      v.acimaDoLimite = true;
      anotar(missao, 'grave', `passou de ${LIMITE_KMH} km/h`);
    }
  } else if (kmh < LIMITE_KMH - 4) {
    v.acimaDoLimite = false;
  }

  // Deixar o motor morrer. `afogando` sobe quando a rotação cai abaixo da
  // marcha lenta com a embreagem colada — é o motor engasgando de verdade.
  if (carro.afogando > 0.8) {
    if (!v.morreu) { v.morreu = true; anotar(missao, 'media', 'deixou o motor morrer'); }
  } else if (carro.afogando < 0.3) {
    v.morreu = false;
  }

  // Andar com o freio de mão puxado.
  if (andando && partida.comandosDoQuadro && partida.comandosDoQuadro.mao) {
    v.maoAndando += dt;
    if (v.maoAndando > 1.2 && !v.anotouMao) {
      v.anotouMao = true;
      anotar(missao, 'leve', 'andou com o freio de mão puxado');
    }
  } else {
    v.maoAndando = 0;
    v.anotouMao = false;
  }

  // Derrapar. No exame, pneu cantando é falta de domínio do veículo.
  if (carro.derrapando > 0.55) {
    v.patinou += dt;
    if (v.patinou > 0.7 && !v.anotouPatinada) {
      v.anotouPatinada = true;
      anotar(missao, 'media', 'perdeu o controle do carro');
    }
  } else {
    v.patinou = 0;
    v.anotouPatinada = false;
  }
}

/** Anota uma falta e, se for o caso, encerra o exame na hora. */
export function anotar(missao, gravidade, texto) {
  const g = GRAVIDADES[gravidade];
  missao.faltas.push({ gravidade, rotulo: g.rotulo, texto, cor: g.cor });
  missao.pontosDeFalta += g.pontos;
  missao.ultimaFalta = { texto, rotulo: g.rotulo, cor: g.cor, restante: 2.6 };
  if (gravidade === 'eliminatoria') {
    reprovar(missao, `Falta eliminatória: ${texto}.`);
  }
}

function reprovar(missao, motivo) {
  missao.concluida = false;
  missao.falhou = true;
  missao.motivo = motivo;
  return { tipo: 'derrota', motivo };
}

// ---------------------------------------------------------------------------
// RESULTADO
// ---------------------------------------------------------------------------

export function avaliarAutoescola(partida) {
  const missao = partida.missao;
  const pontos = missao.pontosDeFalta;
  const aprovado = missao.concluida;
  const eliminatoria = missao.faltas.some((f) => f.gravidade === 'eliminatoria');

  // Estrelas pela limpeza do exame, não pela velocidade: três é exame sem
  // falta nenhuma, que é o que a autoescola chama de "prova limpa".
  let estrelas = 0;
  if (aprovado) {
    estrelas = pontos === 0 ? 3 : pontos <= 1 ? 2 : 1;
  }

  const contagem = { eliminatoria: 0, grave: 0, media: 0, leve: 0 };
  for (const f of missao.faltas) contagem[f.gravidade]++;

  const linhas = [
    { rotulo: 'etapas', valor: `${Math.min(missao.etapa, missao.etapas.length)}/${missao.etapas.length}`,
      bom: missao.etapa >= missao.etapas.length },
    { rotulo: 'pontos em faltas', valor: `${pontos}`, bom: pontos <= LIMITE_DE_PONTOS },
    { rotulo: 'graves', valor: `${contagem.grave}`, bom: contagem.grave === 0 },
    { rotulo: 'médias', valor: `${contagem.media}`, bom: contagem.media === 0 },
    { rotulo: 'leves', valor: `${contagem.leve}`, bom: contagem.leve === 0 },
  ];
  if (eliminatoria) {
    linhas.push({ rotulo: 'eliminatória', valor: missao.faltas.find((f) => f.gravidade === 'eliminatoria').texto, bom: false });
  }
  if (missao.notaDaBaliza !== undefined) {
    linhas.push({ rotulo: 'baliza', valor: `${Math.round(missao.notaDaBaliza * 100)}%`,
      bom: missao.notaDaBaliza > 0.8 });
  }

  // O prêmio é a carteira: quem passa limpo leva mais. Não é um modo de fazer
  // dinheiro, é um modo de aprender — por isso o valor é modesto.
  const premio = aprovado ? 180 + estrelas * 120 : 0;

  // `pontos` é o número que vira recorde do modo. No exame não existe placar,
  // então o que fica guardado é a CARTEIRA: as estrelas da melhor prova. A
  // tela de modos lê esse número como estrela, não como ponto.
  return {
    estrelas, premio, pontos: estrelas,
    sucesso: aprovado,
    motivo: missao.motivo || (aprovado ? 'Aprovado no exame.' : 'Reprovado.'),
    modo: 'autoescola',
    linhas,
  };
}

/** Para onde a bússola aponta: o alvo da etapa em curso. */
export function alvoDaAutoescola(missao) {
  const etapa = missao.etapas && missao.etapas[missao.etapa];
  if (!etapa) return null;
  if (etapa.alvoAtual) return etapa.alvoAtual(missao);
  return etapa.alvo || null;
}
