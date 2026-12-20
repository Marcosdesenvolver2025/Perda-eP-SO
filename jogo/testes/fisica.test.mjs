// A física é o coração do jogo: se ela mudar sem querer, todo o resto muda
// junto. Estes testes fixam o comportamento — não os números exatos, mas o que
// a pessoa sente: acelera, freia, faz curva, gasta combustível, para de vez.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  criarCarro, passo, bater, cantos, paraKmh, trocarMarcha, limiteDoEixo,
  gestoDeAlavanca,
  sincronizarRodas,
} from '../src/jogo/fisica.js';
import { CARROS, carroPorId } from '../src/jogo/carros.js';
import { normalizarAngulo } from '../src/nucleo/matematica.js';

const PARADO = { acelerador: 0, freio: 0, volante: 0, mao: false, sentido: 1 };
const FUNDO = { ...PARADO, acelerador: 1 };

function simular(carro, comandos, segundos, dt = 1 / 120) {
  const passos = Math.round(segundos / dt);
  for (let i = 0; i < passos; i++) passo(carro, comandos, dt);
  return carro;
}

test('o carro acelera e chega a uma velocidade de cruzeiro', () => {
  for (const modelo of CARROS) {
    const carro = criarCarro(modelo.ficha);
    simular(carro, FUNDO, 12);
    const kmh = paraKmh(carro.vx);
    assert.ok(kmh > 45, `${modelo.nome} só chegou a ${kmh.toFixed(1)} km/h em 12 s`);
    assert.ok(kmh < 320, `${modelo.nome} passou de 320 km/h: ${kmh.toFixed(1)}`);
    assert.ok(Number.isFinite(carro.x) && Number.isFinite(carro.z));
  }
});

test('o esportivo é mais rápido que o fusca, e a picape fica no meio', () => {
  const chegar = (id) => {
    const carro = criarCarro(carroPorId(id).ficha);
    simular(carro, FUNDO, 10);
    return carro.vx;
  };
  const fusca = chegar('besouro');
  const esportivo = chegar('faisca');
  const picape = chegar('boiadeira');
  assert.ok(esportivo > picape, 'o esportivo tem que passar a picape');
  assert.ok(picape > fusca, 'a picape tem que passar o fusca');
});

test('o freio para o carro e ele não anda para trás sozinho', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, FUNDO, 6);
  assert.ok(carro.vx > 8, 'precisa estar andando antes de frear');
  simular(carro, { ...PARADO, freio: 1 }, 6);
  assert.equal(carro.vx, 0, 'com o freio pisado o carro tem que parar de vez');
  simular(carro, { ...PARADO, freio: 1 }, 3);
  assert.equal(carro.vx, 0, 'parado com o freio, não pode sair andando sozinho');
});

test('a ré anda para trás', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha, { x: 0, z: 0 }, 0);
  simular(carro, { ...FUNDO, sentido: -1 }, 4);
  assert.ok(carro.vx < -1, `a ré tem que dar velocidade negativa (deu ${carro.vx})`);
  // Ângulo 0 aponta para -Z; andando de ré, o Z tem que AUMENTAR.
  assert.ok(carro.z > 1, `de ré o carro tem que recuar em Z (z = ${carro.z.toFixed(2)})`);
});

test('virar o volante muda o rumo, e para os dois lados', () => {
  const esquerda = criarCarro(carroPorId('pipoca').ficha);
  simular(esquerda, { ...FUNDO, volante: -1 }, 5);
  const direita = criarCarro(carroPorId('pipoca').ficha);
  simular(direita, { ...FUNDO, volante: 1 }, 5);

  assert.ok(Math.abs(esquerda.angulo) > 0.3, 'virando tudo, o carro tem que mudar de rumo');
  assert.ok(esquerda.angulo * direita.angulo < 0, 'um lado tem que girar ao contrário do outro');
  assert.ok(Math.abs(Math.abs(esquerda.angulo) - Math.abs(direita.angulo)) < 0.35,
    'os dois lados têm que ser praticamente simétricos');
});

test('em manobra o carro obedece: esterço geométrico, sem escorregar', () => {
  const carro = criarCarro(carroPorId('besouro').ficha);
  // Acelerador de leve e volante todo virado — é a baliza.
  for (let i = 0; i < 240; i++) {
    passo(carro, { ...PARADO, acelerador: 0.22, volante: 1 }, 1 / 120);
  }
  assert.ok(Math.abs(carro.vx) < 6, 'em manobra a velocidade tem que ficar baixa');
  assert.ok(Math.abs(carro.angulo) > 0.15, 'mesmo devagar, o volante tem que virar o carro');
  assert.ok(Math.abs(carro.vy) < 0.4, 'em manobra o carro não pode sair de lado');
});

test('o freio de mão solta a traseira', () => {
  const comBase = (mao) => {
    const carro = criarCarro(carroPorId('faisca').ficha);
    simular(carro, FUNDO, 6);
    for (let i = 0; i < 90; i++) {
      passo(carro, { ...PARADO, acelerador: 0.6, volante: 1, mao }, 1 / 120);
    }
    return Math.abs(carro.vy);
  };
  assert.ok(comBase(true) > comBase(false),
    'com o freio de mão o carro tem que escorregar mais de lado');
});

test('o combustível cai e o carro morre quando acaba', () => {
  const carro = criarCarro(carroPorId('boiadeira').ficha);
  carro.combustivel = 0.25;

  // Anda até secar o tanque — medir depois de um tempo fixo não serve, porque
  // aí o carro já parou sozinho e a comparação não diz nada.
  let voltas = 0;
  while (carro.combustivel > 0 && voltas < 12000) { passo(carro, FUNDO, 1 / 120); voltas++; }
  assert.equal(carro.combustivel, 0, 'o tanque tem que zerar, não ficar negativo');
  assert.ok(voltas < 12000, 'o tanque tinha que ter acabado');

  const velocidadeAoSecar = carro.vx;
  assert.ok(velocidadeAoSecar > 3, 'o carro ainda tinha que estar andando quando secou');
  simular(carro, FUNDO, 4);
  assert.ok(carro.vx < velocidadeAoSecar - 0.5,
    'sem combustível, o pé no fundo não adianta: o carro tem que perder velocidade');
});

test('acelerar leve gasta menos que acelerar fundo no mesmo tempo', () => {
  const gastar = (acelerador) => {
    const carro = criarCarro(carroPorId('pipoca').ficha);
    simular(carro, { ...PARADO, acelerador }, 15);
    return carro.combustivelGasto;
  };
  assert.ok(gastar(0.35) < gastar(1) * 0.8, 'pé leve tem que economizar de verdade');
});

test('a mesma entrada dá sempre o mesmo resultado', () => {
  const rodar = () => {
    const carro = criarCarro(carroPorId('diplomata').ficha);
    for (let i = 0; i < 600; i++) {
      passo(carro, { ...FUNDO, volante: Math.sin(i / 40) }, 1 / 120);
    }
    return [carro.x, carro.z, carro.angulo, carro.vx];
  };
  assert.deepEqual(rodar(), rodar());
});

test('bater tira velocidade, machuca a lataria e não explode a conta', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, FUNDO, 8);
  const antes = Math.abs(carro.vx);
  bater(carro, 0, 1, 1);
  assert.ok(Math.abs(carro.vx) < antes, 'depois da batida tem que sobrar menos velocidade');
  assert.ok(carro.dano > 0 && carro.dano <= 1, 'o dano tem que ficar entre 0 e 1');
  assert.ok(Number.isFinite(carro.vx) && Number.isFinite(carro.vy));
});

test('os quatro cantos do carro têm o tamanho da ficha', () => {
  const modelo = carroPorId('diplomata');
  const carro = criarCarro(modelo.ficha, { x: 10, z: -4 }, 0.7);
  const q = cantos(carro);
  assert.equal(q.length, 4);
  const lado = Math.hypot(q[0].x - q[1].x, q[0].z - q[1].z);
  const frente = Math.hypot(q[1].x - q[2].x, q[1].z - q[2].z);
  assert.ok(Math.abs(lado - modelo.ficha.largura) < 1e-6);
  assert.ok(Math.abs(frente - modelo.ficha.comprimento) < 1e-6);
});

test('pista escorregadia: o carro vira menos e o pneu escorrega mais', () => {
  // Medir o deslize pela velocidade lateral engana: com pouca aderência o
  // carro subesterça, sai quase reto e a lateral fica PEQUENA. O que se sente
  // é outra coisa — ele obedece menos ao volante, e o pneu canta.
  //
  // Duas armadilhas, as duas aprendidas no dia em que a física virou quatro
  // rodas de verdade:
  //
  //   1. Os dois carros têm que ENTRAR na curva na mesma velocidade. Deixando
  //      cada um acelerar por conta própria, o da chuva chega a 33 km/h e o do
  //      seco a 51 — e aí o do seco escorrega mais só porque está pedindo
  //      muito mais do pneu. Mesma armadilha do teste de frenagem logo abaixo.
  //   2. O volante não pode ir até o batente. No batente os dois estão MUITO
  //      além do pico de aderência, os dois deslizam o tempo todo, e a conta
  //      satura igual nos dois. O que separa chuva de seco é a faixa do meio:
  //      um volante em que o pneu seco ainda aguenta e o molhado já não.
  const medir = (atrito) => {
    const carro = criarCarro(carroPorId('diplomata').ficha);
    carro.vx = 22;
    carro.marcha = 4;
    sincronizarRodas(carro);
    const anguloInicial = carro.angulo;
    let escorregou = 0;
    for (let i = 0; i < 240; i++) {
      passo(carro, { ...PARADO, acelerador: 0.5, volante: 0.6 }, 1 / 120, { atrito });
      escorregou += carro.derrapando;
    }
    return {
      virou: Math.abs(normalizarAngulo(carro.angulo - anguloInicial)),
      escorregou: escorregou / 240,
    };
  };
  const molhado = medir(0.74);
  const seco = medir(1.04);
  assert.ok(molhado.virou < seco.virou,
    `na chuva o carro tem que virar menos (${molhado.virou.toFixed(3)} vs ${seco.virou.toFixed(3)})`);
  assert.ok(molhado.escorregou > seco.escorregou,
    'na chuva o pneu tem que passar mais tempo escorregando');
});

test('na chuva o carro demora mais para frear', () => {
  // Partem da MESMA velocidade de propósito: se cada um acelerasse por conta
  // própria, o da chuva chegaria mais devagar ao ponto de freada e a distância
  // menor não provaria nada.
  const distanciaDeFrenagem = (atrito) => {
    const carro = criarCarro(carroPorId('diplomata').ficha);
    carro.vx = 25;
    const inicio = carro.distancia;
    let voltas = 0;
    while (carro.vx > 0.2 && voltas < 4000) {
      passo(carro, { ...PARADO, freio: 1 }, 1 / 120, { atrito });
      voltas++;
    }
    return carro.distancia - inicio;
  };
  const molhado = distanciaDeFrenagem(0.74);
  const seco = distanciaDeFrenagem(1.04);
  assert.ok(molhado > seco * 1.1,
    `a frenagem na chuva tem que ser bem mais longa (${molhado.toFixed(1)} m vs ${seco.toFixed(1)} m)`);
});

test('com pouca aderência o carro patina em vez de disparar', () => {
  const acelerar = (atrito) => {
    const carro = criarCarro(carroPorId('faisca').ficha);
    for (let i = 0; i < 360; i++) passo(carro, FUNDO, 1 / 120, { atrito });
    return carro.vx;
  };
  assert.ok(acelerar(0.74) < acelerar(1.04) * 0.97,
    'com menos aderência o carro tem que acelerar mais devagar');
});

test('o eixo de tração muda quem patina', () => {
  // A picape é integral: distribui a força nas quatro rodas e por isso sai
  // melhor do lugar que um traseiro de mesma potência num piso ruim.
  const arrancada = (id, atrito) => {
    const carro = criarCarro(carroPorId(id).ficha);
    for (let i = 0; i < 180; i++) passo(carro, FUNDO, 1 / 120, { atrito });
    return carro.distancia;
  };
  const noBarro = 0.6;
  assert.ok(arrancada('boiadeira', noBarro) > 0, 'a picape tem que sair do lugar');
  assert.ok(arrancada('faisca', 1.04) > arrancada('faisca', noBarro),
    'o esportivo tem que perder arrancada no piso ruim');
});

test('nenhum carro do catálogo tem ficha faltando', () => {
  const obrigatorios = [
    'massa', 'entreEixos', 'largura', 'comprimento', 'torqueMaximo', 'relacoes',
    'diferencial', 'raioRoda', 'rotacaoMaxima', 'forcaFreio', 'aderencia',
    'rigidezFrente', 'rigidezTras', 'estercoMaximo', 'tanque', 'consumoBase',
  ];
  for (const modelo of CARROS) {
    for (const campo of obrigatorios) {
      assert.ok(modelo.ficha[campo] !== undefined,
        `${modelo.nome} está sem ${campo}`);
    }
    assert.ok(modelo.ficha.relacoes.length > 0, `${modelo.nome} está sem marchas`);
    assert.ok(modelo.ficha.distribuicaoTraseira > 0.2 && modelo.ficha.distribuicaoTraseira < 0.8,
      `${modelo.nome} tem distribuição de peso impossível`);
  }
});

// ---------------------------------------------------------------------------
// CÂMBIO MANUAL
// ---------------------------------------------------------------------------

const MANUAL = { ...FUNDO, cambio: 'manual' };

test('no manual o carro não troca de marcha sozinho', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, MANUAL, 10);
  assert.equal(carro.marcha, 1, 'ninguém pediu para trocar, então tem que continuar na primeira');
  assert.ok(carro.cortando, 'na primeira a 10 s o motor tem que estar no corte');
});

test('o corte do limitador tira a aceleração', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, MANUAL, 8);
  assert.ok(carro.cortando, 'precisa estar no corte para o teste valer');
  const antes = carro.vx;
  simular(carro, MANUAL, 3);
  assert.ok(carro.vx - antes < 0.6,
    `no corte o carro quase não ganha velocidade (ganhou ${(carro.vx - antes).toFixed(2)} m/s)`);
});

test('subir a marcha no corte destrava a aceleração', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, MANUAL, 8);
  const noCorte = carro.vx;
  assert.equal(trocarMarcha(carro, 1), 'trocou');
  assert.equal(carro.marcha, 2);
  simular(carro, MANUAL, 3);
  assert.ok(carro.vx > noCorte + 2,
    `depois de subir a marcha o carro tem que voltar a acelerar `
    + `(foi de ${noCorte.toFixed(1)} para ${carro.vx.toFixed(1)} m/s)`);
});

test('sair do lugar em marcha alta afoga o motor', () => {
  const daPrimeira = criarCarro(carroPorId('pipoca').ficha);
  simular(daPrimeira, MANUAL, 4);

  const daQuinta = criarCarro(carroPorId('pipoca').ficha);
  daQuinta.marcha = 5;
  simular(daQuinta, MANUAL, 4);

  assert.ok(daQuinta.afogando > 0.5, 'parado em quinta o motor tem que estar afogando');
  assert.ok(daQuinta.vx < daPrimeira.vx * 0.55,
    `sair em quinta tem que ser bem pior que em primeira `
    + `(${daQuinta.vx.toFixed(1)} contra ${daPrimeira.vx.toFixed(1)} m/s)`);
});

test('a embreagem protege a saída em primeira e segunda', () => {
  for (const marcha of [1, 2]) {
    const carro = criarCarro(carroPorId('pipoca').ficha);
    carro.marcha = marcha;
    simular(carro, MANUAL, 1.5);
    assert.ok(carro.afogando < 0.2,
      `saindo em ${marcha}ª o motor não pode afogar (afogando ${carro.afogando.toFixed(2)})`);
    assert.ok(carro.vx > 1, `saindo em ${marcha}ª o carro tem que sair do lugar`);
  }
});

test('trocar de marcha respeita os limites e a ré', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);   // 5 marchas
  assert.equal(trocarMarcha(carro, -1), 'no-limite', 'abaixo da primeira não há');
  for (let i = 1; i < 5; i++) assert.equal(trocarMarcha(carro, 1), 'trocou');
  assert.equal(carro.marcha, 5);
  assert.equal(trocarMarcha(carro, 1), 'no-limite', 'acima da última não há');

  carro.sentido = -1;
  assert.equal(trocarMarcha(carro, 1), 'sem-cambio', 'na ré não se troca marcha');

  const eletrico = criarCarro(carroPorId('silencio').ficha);
  assert.equal(trocarMarcha(eletrico, 1), 'sem-cambio', 'elétrico não tem marcha para trocar');
});

test('a troca custa um instante de embreagem pisada', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, MANUAL, 6);
  trocarMarcha(carro, 1);
  assert.ok(carro.trocouMarcha > 0, 'logo depois da troca a embreagem está pisada');
  simular(carro, MANUAL, 0.5);
  assert.equal(carro.trocouMarcha, 0, 'e passa sozinha');
});

test('o automático continua trocando sozinho', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, FUNDO, 10);
  assert.ok(carro.marcha > 2, `o automático tinha que ter subido as marchas (está na ${carro.marcha}ª)`);
  assert.equal(carro.afogando, 0, 'no automático nunca afoga');
  assert.equal(carro.cortando, false, 'nem fica no corte');
});

/**
 * O SINAL DO VOLANTE.
 *
 * Este teste existe porque o jogo passou semanas com a direção invertida: o
 * volante girava para a direita e o carro ia para a esquerda. Nenhum teste
 * pegava, porque todos conferiam magnitude — "virou", "virou mais", "voltou ao
 * meio" — e nunca PARA QUE LADO. Quem joga corrige sozinho em dois minutos e
 * acha que a culpa é sua.
 *
 * A referência é a do próprio código: `direita(a) = (cos a, -sen a)`. Virando
 * para a direita, o carro tem que terminar deslocado NESSA direção.
 */
test('volante para a direita leva o carro para a direita', () => {
  for (const anguloInicial of [0, Math.PI / 2, -2.1, 3.0]) {
    const direitaX = Math.cos(anguloInicial);
    const direitaZ = -Math.sin(anguloInicial);

    for (const [rotulo, volante, esperado] of [['direita', 1, 1], ['esquerda', -1, -1]]) {
      const carro = criarCarro(carroPorId('diplomata').ficha, { x: 0, z: 0 }, anguloInicial);
      simular(carro, { ...FUNDO, volante }, 2.2);
      const desvio = carro.x * direitaX + carro.z * direitaZ;
      assert.ok(Math.sign(desvio) === esperado && Math.abs(desvio) > 0.8,
        `largando em ${anguloInicial.toFixed(2)} rad e virando para a ${rotulo}, `
        + `o carro andou ${desvio.toFixed(2)} m para a direita do motorista`);
    }
  }
});

test('não existe degrau na passagem de manobra para curva', () => {
  // O carro acelera reto e vira sempre o mesmo tanto. Se houvesse um degrau
  // na troca de modelo, a taxa de guinada daria um salto ao cruzar a faixa —
  // e é esse salto que se sentia como repuxo ao sair da vaga.
  const carro = criarCarro(carroPorId('diplomata').ficha);
  const comandos = { ...FUNDO, volante: 0.5 };
  let anterior = 0;
  let maiorSalto = 0;
  for (let i = 0; i < 120 * 6; i++) {
    passo(carro, comandos, 1 / 120);
    const kmh = paraKmh(carro.vx);
    if (kmh > 2 && kmh < 40) {
      maiorSalto = Math.max(maiorSalto, Math.abs(carro.giro - anterior));
    }
    anterior = carro.giro;
  }
  assert.ok(maiorSalto < 0.012,
    `a taxa de guinada saltou ${maiorSalto.toFixed(4)} rad/s num passo só`);
});

test('o pneu agarra mais no total e menos por quilo quando carregado', () => {
  const nominal = 5000;
  const meio = limiteDoEixo(1, nominal, nominal);
  const dobro = limiteDoEixo(1, nominal * 2, nominal);
  const metade = limiteDoEixo(1, nominal * 0.5, nominal);

  assert.ok(Math.abs(meio - nominal) < 1e-9,
    'na carga nominal o limite tem que ser exatamente atrito × carga');
  assert.ok(dobro > meio, 'carga dobrada tem que segurar MAIS no total');
  assert.ok(dobro < meio * 2, 'carga dobrada não pode segurar o dobro');
  assert.ok(metade > meio * 0.5, 'eixo aliviado rende mais por quilo');
  assert.ok(metade < meio, 'eixo aliviado não pode segurar mais no total');
});

/**
 * A consequência que se sente: frear no meio da curva alivia a traseira e ela
 * sai. Com a aderência crescendo reto com o peso, esse efeito quase não
 * aparecia — e é ele que separa dirigir de apontar.
 */
test('frear no meio da curva solta a traseira', () => {
  const ficha = carroPorId('diplomata').ficha;
  const rabo = (freio) => {
    const carro = criarCarro(ficha);
    carro.vx = 24;
    for (let i = 0; i < 100; i++) passo(carro, { ...PARADO, volante: 0.75 }, 1 / 120);
    const antes = Math.abs(carro.vy);
    for (let i = 0; i < 60; i++) passo(carro, { ...PARADO, volante: 0.75, freio }, 1 / 120);
    return Math.abs(carro.vy) - antes;
  };
  assert.ok(rabo(1) > rabo(0),
    'freando ou não, a traseira escorregou igual — a transferência de peso não está pesando');
});

test('a baliza continua obediente: devagar o carro segue o volante', () => {
  for (const modelo of CARROS) {
    const carro = criarCarro(modelo.ficha);
    carro.vx = 1.2;                       // ~4 km/h, velocidade de manobra
    const antes = carro.angulo;
    for (let i = 0; i < 120 * 2; i++) {
      passo(carro, { ...PARADO, acelerador: 0.15, volante: 1 }, 1 / 120);
    }
    const virou = Math.abs(normalizarAngulo(carro.angulo - antes));
    assert.ok(virou > 0.3,
      `${modelo.nome}: em dois segundos de manobra o carro só virou ${virou.toFixed(2)} rad`);
  }
});

// ---------------------------------------------------------------------------
// QUATRO RODAS DE VERDADE
//
// O que esta parte protege é tudo o que a física de bicicleta não conseguia
// fazer: uma roda travar e a outra não, o pneu perder o pico, a embreagem
// patinar, o volante dar volta inteira, e o carro escorregar para o lado CERTO.
// ---------------------------------------------------------------------------

/**
 * O SINAL DA DERRAPAGEM.
 *
 * Irmão do teste do volante lá em cima, e pelo mesmo motivo. A física antiga
 * calculava a guinada tratando `vy` como velocidade para a esquerda e depois
 * levava o carro para o mundo tratando `vy` como velocidade para a direita. Os
 * dois sinais trocados em lugares diferentes, e nenhum teste pegava, porque
 * todos mediam `Math.abs(vy)`. Resultado: derrapagem para o lado errado.
 */
test('derrapando para a esquerda, o carro anda para a esquerda no mundo', () => {
  for (const anguloInicial of [0, 1.1, -2.4, 3.0]) {
    // `direita(a) = (cos a, -sen a)` — a referência é a do próprio código.
    const direitaX = Math.cos(anguloInicial);
    const direitaZ = -Math.sin(anguloInicial);

    for (const [rotulo, lateral, esperado] of [['esquerda', 6, -1], ['direita', -6, 1]]) {
      const carro = criarCarro(carroPorId('diplomata').ficha, { x: 0, z: 0 }, anguloInicial);
      carro.vx = 20;
      carro.vy = lateral;
      sincronizarRodas(carro);
      for (let i = 0; i < 12; i++) passo(carro, PARADO, 1 / 120);
      const desvio = carro.x * direitaX + carro.z * direitaZ;
      assert.equal(Math.sign(desvio), esperado,
        `escorregando para a ${rotulo} em ${anguloInicial.toFixed(2)} rad, `
        + `o carro andou ${desvio.toFixed(3)} m para a direita do motorista`);
    }
  }
});

test('o aro dá volta inteira e as rodas seguem', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  for (let i = 0; i < 240; i++) passo(carro, { ...PARADO, volante: 1 }, 1 / 120);
  assert.ok(carro.aroVolante > Math.PI * 2.4,
    `no batente o aro tem que estar perto de 450° (está em ${(carro.aroVolante * 57.3).toFixed(0)}°)`);
  // E tem que passar LONGE de uma volta fechada: aro no batente parecendo reto
  // é o que fazia o volante parecer quebrado.
  assert.ok(Math.abs(carro.aroVolante % (Math.PI * 2)) > 0.6,
    'no batente o aro não pode cair em cima de uma volta fechada');
  // Volante para a direita, rodas para a direita, e `esterco` é positivo-para-a-esquerda.
  assert.ok(carro.esterco < -0.3, 'com o aro no batente as rodas têm que estar viradas');

  // E volta ao centro quando o comando volta.
  for (let i = 0; i < 240; i++) passo(carro, PARADO, 1 / 120);
  assert.ok(Math.abs(carro.aroVolante) < 0.05, 'soltando, o aro tem que voltar ao centro');
  assert.ok(Math.abs(carro.esterco) < 0.02, 'e as rodas com ele');
});

test('Ackermann: a roda de dentro vira mais que a de fora', () => {
  const carro = criarCarro(carroPorId('diplomata').ficha);
  for (let i = 0; i < 240; i++) passo(carro, { ...PARADO, volante: 1 }, 1 / 120);
  // Virando para a direita, a de dentro é a DIREITA.
  assert.ok(Math.abs(carro.estercoDireita) > Math.abs(carro.estercoEsquerda) * 1.03,
    `a roda de dentro tem que virar mais `
    + `(${carro.estercoDireita.toFixed(3)} contra ${carro.estercoEsquerda.toFixed(3)})`);
});

test('sem ABS a roda trava; com ABS ela continua girando', () => {
  const frear = (abs) => {
    const ficha = { ...carroPorId('diplomata').ficha, abs };
    const carro = criarCarro(ficha);
    carro.vx = 25;
    carro.marcha = 5;
    sincronizarRodas(carro);
    let travou = 0;
    const partiu = carro.distancia;
    for (let i = 0; i < 1200 && carro.vx > 1; i++) {
      passo(carro, { ...PARADO, freio: 1 }, 1 / 120);
      if (carro.rodas.some((r) => Math.abs(r.omega) < 0.5)) travou++;
    }
    return { travou, distancia: carro.distancia - partiu };
  };
  const sem = frear(false);
  const com = frear(true);
  assert.ok(sem.travou > 20, 'freio no fundo sem ABS tem que travar roda');
  assert.ok(com.travou < sem.travou / 3, 'o ABS existe justamente para não travar');
  assert.ok(com.distancia < sem.distancia,
    `com ABS tem que parar mais curto (${com.distancia.toFixed(1)} m contra ${sem.distancia.toFixed(1)} m)`);
});

test('roda travada não vira o carro', () => {
  // A lição inteira do ABS numa linha: borracha deslizando não escolhe direção.
  const virar = (freio) => {
    const carro = criarCarro(carroPorId('diplomata').ficha);
    carro.vx = 25;
    carro.marcha = 5;
    sincronizarRodas(carro);
    const antes = carro.angulo;
    for (let i = 0; i < 90; i++) passo(carro, { ...PARADO, volante: 1, freio }, 1 / 120);
    return Math.abs(normalizarAngulo(carro.angulo - antes));
  };
  assert.ok(virar(1) < virar(0) * 0.8,
    'com as rodas travadas o carro tem que obedecer bem menos ao volante');
});

test('a roda de tração patina na arrancada em piso ruim', () => {
  const carro = criarCarro(carroPorId('trovao').ficha);
  let patinou = false;
  for (let i = 0; i < 180; i++) {
    passo(carro, { ...PARADO, acelerador: 1 }, 1 / 120, { atrito: 0.55 });
    // Tração traseira: as rodas 2 e 3 giram, o carro não acompanha.
    const rodaNoAr = carro.rodas[2].omega * carro.ficha.raioRoda;
    if (rodaNoAr > carro.vx + 2) patinou = true;
  }
  assert.ok(patinou, 'motor forte em piso ruim tem que patinar a roda, não disparar');
  assert.ok(carro.derrapando > 0.2, 'e isso tem que aparecer como derrapagem para o som e a fumaça');
});

test('as rodas não giram ao contrário com o freio no fundo', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  carro.vx = 18;
  sincronizarRodas(carro);
  for (let i = 0; i < 600; i++) {
    passo(carro, { ...PARADO, freio: 1 }, 1 / 120);
    for (const roda of carro.rodas) {
      assert.ok(roda.omega >= -1e-6, `roda girando para trás com o freio: ${roda.omega}`);
    }
  }
});

test('na ré as rodas giram para trás', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha, { x: 0, z: 0 }, 0);
  for (let i = 0; i < 360; i++) {
    passo(carro, { ...PARADO, acelerador: 0.6, sentido: -1 }, 1 / 120);
  }
  assert.ok(carro.vx < -1, 'a ré tem que dar velocidade negativa');
  for (const roda of carro.rodas) {
    assert.ok(roda.omega < 0, 'de ré, as quatro rodas giram para trás');
  }
  assert.ok(carro.rotacaoReal > carro.ficha.marchaLenta * 0.8,
    'e o motor continua girando para o lado certo, que é o único lado que ele tem');
});

test('o carro rasteja em D e fica parado com o freio', () => {
  // É a manobra inteira: baliza se faz com o pé fora do acelerador. Carro de
  // câmbio faz isso na embreagem, automático faz no conversor, e sem isso não
  // existe autoescola.
  const rastejar = (comandos) => {
    const carro = criarCarro(carroPorId('diplomata').ficha);
    for (let i = 0; i < 480; i++) passo(carro, { ...PARADO, ...comandos }, 1 / 120);
    return carro;
  };
  const solto = rastejar({});
  assert.ok(paraKmh(solto.vx) > 3, `em D e sem pedal nenhum o carro tem que rastejar `
    + `(ficou em ${paraKmh(solto.vx).toFixed(1)} km/h)`);
  assert.ok(paraKmh(solto.vx) < 16, 'mas rastejar é passo de fila, não é andar');

  assert.equal(rastejar({ freio: 1 }).vx, 0, 'com o freio pisado ele fica parado');
  assert.ok(Math.abs(rastejar({ neutro: true }).vx) < 0.2, 'e no neutro não anda');
});

test('a embreagem patina na largada e cola quando o carro anda', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  passo(carro, { ...PARADO, acelerador: 1, cambio: 'manual' }, 1 / 120);
  assert.ok(carro.embreagem < 0.9, 'parado, a embreagem tem que estar patinando');
  simular(carro, { ...PARADO, acelerador: 1, cambio: 'manual' }, 3);
  assert.ok(carro.embreagem > 0.98, 'com o carro andando ela tem que estar colada');
  assert.ok(carro.patinandoEmbreagem < 0.2, 'e parar de patinar');
});

test('o motor não morre, nem no pior caso', () => {
  for (const modelo of CARROS) {
    const carro = criarCarro(modelo.ficha);
    if (modelo.ficha.marchaLenta <= 0) continue;   // elétrico não tem o que morrer
    carro.marcha = modelo.ficha.relacoes.length;   // última marcha, parado
    simular(carro, { ...PARADO, acelerador: 1, cambio: 'manual' }, 5);
    assert.ok(carro.rotacaoReal > modelo.ficha.marchaLenta * 0.5,
      `${modelo.nome} afogou de vez: ${carro.rotacaoReal.toFixed(0)} rpm`);
  }
});

test('trocar de marcha põe a mão na alavanca, e ela volta', () => {
  const carro = criarCarro(carroPorId('pipoca').ficha);
  simular(carro, { ...FUNDO, cambio: 'manual' }, 4);
  assert.equal(carro.maoNaMarcha, 0, 'antes da troca a mão está nas duas no volante');

  trocarMarcha(carro, 1);
  assert.equal(carro.gestoTipo, 'marcha');
  assert.equal(carro.gestoDirecao, 1, 'subir marcha empurra a alavanca para frente');
  simular(carro, { ...FUNDO, cambio: 'manual' }, 0.25);
  assert.ok(carro.maoNaMarcha > 0.5, 'no meio do gesto a mão está na alavanca');
  simular(carro, { ...FUNDO, cambio: 'manual' }, 0.6);
  assert.equal(carro.maoNaMarcha, 0, 'e depois volta para o volante');
  assert.equal(carro.gestoTipo, 'nenhum');

  trocarMarcha(carro, -1);
  assert.equal(carro.gestoDirecao, -1, 'descer marcha puxa a alavanca para trás');

  gestoDeAlavanca(carro, 'R');
  assert.equal(carro.gestoTipo, 're', 'engatar a ré é outro gesto: aperta e puxa');
});

test('o volante devolve torque, e ele fica leve quando o pneu larga', () => {
  const medir = (atrito) => {
    const carro = criarCarro(carroPorId('diplomata').ficha);
    carro.vx = 22;
    carro.marcha = 4;
    sincronizarRodas(carro);
    let pico = 0;
    for (let i = 0; i < 240; i++) {
      passo(carro, { ...PARADO, volante: 1 }, 1 / 120, { atrito });
      pico = Math.max(pico, Math.abs(carro.torqueVolante));
    }
    return { pico, fim: Math.abs(carro.torqueVolante) };
  };
  const seco = medir(1.04);
  assert.ok(seco.pico > 0.02, 'virando a 80 km/h a mão tem que sentir alguma coisa');
  assert.ok(seco.fim < seco.pico,
    'passado o pico de aderência o volante tem que aliviar — é o aviso de que vai largar');
});

test('acelerar no meio da curva custa curva', () => {
  // A elipse de atrito, sentida pelo motorista: o mesmo volante, na mesma
  // velocidade, vira menos com o pé no fundo, porque o pneu que empurra está
  // gastando atrito empurrando e sobra menos para virar.
  //
  // O carro é de tração DIANTEIRA de propósito. Num tração traseira o mesmo
  // fenômeno aparece do outro lado — o pneu que perde aderência é o de trás, a
  // traseira sai e o carro GIRA mais, não menos. Os dois são a mesma elipse; a
  // diferença é qual ponta larga primeiro, e é por isso que tração dianteira
  // subesterça acelerando e traseira sobresterça. Aqui mede-se a ponta cujo
  // sintoma é ângulo menor.
  const virar = (acelerador) => {
    const carro = criarCarro(carroPorId('alvorada').ficha);
    carro.vx = 24;
    carro.marcha = 3;
    sincronizarRodas(carro);
    const antes = carro.angulo;
    for (let i = 0; i < 150; i++) {
      passo(carro, { ...PARADO, volante: 0.8, acelerador }, 1 / 120);
    }
    return Math.abs(normalizarAngulo(carro.angulo - antes));
  };
  assert.ok(virar(1) < virar(0.1),
    'com o pé no fundo o tração dianteira tem que fazer uma curva mais aberta');
});

test('num tração traseira acelerar no meio da curva solta a traseira', () => {
  // A outra ponta da mesma elipse, e o motivo de um Opala ser outro bicho.
  const deslizar = (acelerador) => {
    const carro = criarCarro(carroPorId('trovao').ficha);
    carro.vx = 24;
    carro.marcha = 3;
    sincronizarRodas(carro);
    let pico = 0;
    for (let i = 0; i < 150; i++) {
      passo(carro, { ...PARADO, volante: 0.8, acelerador }, 1 / 120);
      pico = Math.max(pico, Math.max(carro.rodas[2].uso, carro.rodas[3].uso));
    }
    return pico;
  };
  assert.ok(deslizar(1) > deslizar(0.1) * 1.2,
    'pé no fundo no meio da curva tem que fazer o pneu traseiro largar');
});

test('nada vira NaN depois de um quarto de hora de abuso', () => {
  const carro = criarCarro(carroPorId('faisca').ficha);
  for (let i = 0; i < 120 * 60; i++) {
    const comandos = {
      acelerador: i % 7 < 4 ? 1 : 0,
      freio: i % 13 < 3 ? 1 : 0,
      volante: Math.sin(i / 11) * (i % 5 === 0 ? 1 : 0.3),
      mao: i % 97 < 12,
      sentido: i % 601 < 60 ? -1 : 1,
      neutro: i % 211 < 8,
      cambio: i % 2 ? 'manual' : 'auto',
    };
    passo(carro, comandos, 1 / 120, { atrito: 0.5 + 0.6 * ((i % 300) / 300) });
    if (i % 83 === 0) trocarMarcha(carro, i % 166 === 0 ? 1 : -1);
    if (i % 311 === 0) bater(carro, 1, 0, 1, 12);
  }
  for (const campo of ['x', 'z', 'angulo', 'vx', 'vy', 'giro', 'esterco', 'rotacaoReal',
    'omegaMotor', 'aroVolante', 'derrapando', 'dano', 'combustivel']) {
    assert.ok(Number.isFinite(carro[campo]), `${campo} virou ${carro[campo]}`);
  }
  for (const roda of carro.rodas) {
    assert.ok(Number.isFinite(roda.omega) && Number.isFinite(roda.carga), 'roda com número inválido');
  }
});
