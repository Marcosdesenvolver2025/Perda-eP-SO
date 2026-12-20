// O PNEU — o único lugar onde o carro toca o chão.
//
// Tudo o que se sente dirigindo nasce aqui. O modelo é o de escova (brush
// model) na forma que Hans Pacejka descreve em Tyre and Vehicle Dynamics e
// que Brian Beckman ("The Physics of Racing") e Marco Monster ("Car Physics
// for Games") deixaram do tamanho de um jogo. Nada aqui foi copiado de jogo
// nenhum: são as fórmulas publicadas, ajustadas a mão até a sensação ficar
// boa.
//
// Três ideias, e elas explicam quase tudo o que o carro faz:
//
//   1. O pneu não tem "aderência", tem uma CURVA. A força cresce quase reta
//      enquanto a borracha ainda gruda no chão, faz um pico quando parte da
//      pisada começa a deslizar, e DESCE depois do pico. É a descida que faz
//      o carro escorregar de verdade em vez de bater num teto invisível —
//      perdeu o pico, perdeu a curva, e recuperar exige tirar o pé.
//
//   2. Longitudinal e lateral saem do MESMO estoque de atrito. Quem está
//      freando com tudo não tem mais nada para virar; quem está virando no
//      limite não pode acelerar. Isso é a elipse de atrito, e aqui ela
//      aparece sozinha, sem fórmula extra, porque a conta é feita com o
//      vetor de escorregamento inteiro em vez de um eixo de cada vez.
//
//   3. O pneu rende MENOS por quilo quanto mais peso tem em cima. Por isso
//      transferência de peso importa: aliviar a traseira numa freada de
//      curva tira mais aderência do que a conta reta diz, e é por isso que o
//      carro roda quando se freia no meio da curva.

import { limitar } from '../nucleo/matematica.js';

/**
 * Velocidade de referência mínima, em m/s.
 *
 * O escorregamento é uma razão — velocidade de deslize dividida pela
 * velocidade de rodagem — e perto de zero essa divisão explode. O piso evita
 * isso e tem significado físico: abaixo dele a força vira linear na
 * velocidade de deslize, que é exatamente como a borracha se comporta quando
 * o carro está quase parado. É também o que deixa a baliza mansa em vez de
 * tremer.
 */
export const VELOCIDADE_REFERENCIA = 1.6;

/** Quanto do pico sobra quando o pneu está deslizando de vez. */
export const QUEDA_APOS_PICO = 0.76;

/**
 * Escorregamento em que a força faz o pico, para um pneu de referência.
 *
 * 0,13 dá pico a uns 7,5° de deriva, que é onde um pneu de rua faz mesmo.
 */
export const PICO_PADRAO = 0.13;

/**
 * Rigidez de referência (N/rad por eixo). As fichas dos carros guardam a
 * rigidez de cada eixo; é a razão contra esta aqui que decide se o pneu do
 * carro faz o pico mais cedo (duro, nervoso) ou mais tarde (macio, avisado).
 */
export const RIGIDEZ_REFERENCIA = 48000;

/**
 * Onde o pneu deste carro faz o pico.
 *
 * Pneu duro avisa pouco e larga cedo; pneu macio deforma mais e segura até
 * mais tarde. A faixa é apertada de propósito — fora dela o carro deixa de
 * se comportar como carro.
 */
export function picoDoPneu(rigidezDoEixo) {
  const razao = RIGIDEZ_REFERENCIA / Math.max(1000, rigidezDoEixo);
  return limitar(PICO_PADRAO * razao, 0.085, 0.21);
}

/**
 * Quanto o coeficiente de atrito cai conforme a carga sobe.
 *
 * Dois pneus com o dobro do peso em cima não seguram o dobro. A queda é
 * suave e limitada: uma hipérbole mansa em volta da carga nominal.
 */
export function coeficienteDeCarga(carga, cargaNominal) {
  const relativa = carga / Math.max(1, cargaNominal);
  return limitar(1 / (1 + 0.22 * (relativa - 1)), 0.78, 1.22);
}

/**
 * A curva: coeficiente de atrito em função do escorregamento.
 *
 * Sobe como um quarto de seno até o pico (derivada máxima na origem, que é a
 * rigidez do pneu), e depois cai numa gaussiana até o patamar de deslize.
 * Contínua, derivável, e barata — três coisas que a Magic Formula inteira
 * não é num celular.
 */
export function atritoDoEscorrega(escorrega, pico, escorregaDoPico) {
  if (escorrega <= 1e-9) return 0;
  if (escorrega < escorregaDoPico) {
    return pico * Math.sin((Math.PI / 2) * (escorrega / escorregaDoPico));
  }
  const deslize = pico * QUEDA_APOS_PICO;
  const t = (escorrega - escorregaDoPico) / (escorregaDoPico * 3.2);
  return deslize + (pico - deslize) * Math.exp(-t * t);
}

/**
 * A força de um pneu, no referencial do próprio pneu.
 *
 * Entra:
 *   vl     velocidade do ponto de contato ao longo do pneu (m/s, + = frente)
 *   vc     velocidade do ponto de contato de través (m/s, + = para a esquerda)
 *   omega  velocidade angular da roda (rad/s, + = girando para frente)
 *   raio   raio de rolagem (m)
 *   carga  peso em cima deste pneu (N)
 *   cargaNominal  carga de projeto (N) — peso do carro dividido por 4
 *   atrito pico de atrito do conjunto pneu × piso
 *   pico   escorregamento em que a força faz o pico (de `picoDoPneu`)
 *
 * Sai: { fl, fc, escorrega, uso }
 *   fl, fc    força no referencial do pneu (N)
 *   escorrega módulo do escorregamento normalizado
 *   uso       0..1+, quanto do pico de aderência está sendo gasto
 *
 * O sinal é o de sempre: a força é CONTRÁRIA ao escorregamento. Quem gira
 * mais rápido que o chão é empurrado para frente (tração); quem gira mais
 * devagar é puxado para trás (freio); quem anda de lado é empurrado de volta.
 */
export function forcaDoPneu(vl, vc, omega, raio, carga, cargaNominal, atrito, pico) {
  if (carga <= 1) return { fl: 0, fc: 0, escorrega: 0, uso: 0 };

  const velocidadeDaRoda = omega * raio;
  const referencia = Math.max(
    Math.abs(velocidadeDaRoda), Math.abs(vl), VELOCIDADE_REFERENCIA,
  );

  // Deslize do ponto de contato CONTRA o chão: longitudinalmente, a diferença
  // entre o que a roda roda e o que o carro anda; de través, a travessia toda,
  // porque a roda não roda de lado.
  const escorregaL = (vl - velocidadeDaRoda) / referencia;
  const escorregaC = vc / referencia;
  const escorrega = Math.hypot(escorregaL, escorregaC);
  if (escorrega <= 1e-9) return { fl: 0, fc: 0, escorrega: 0, uso: 0 };

  const picoDeAtrito = atrito * coeficienteDeCarga(carga, cargaNominal);
  const coeficiente = atritoDoEscorrega(escorrega, picoDeAtrito, pico);
  const forca = coeficiente * carga;

  return {
    fl: (-escorregaL / escorrega) * forca,
    fc: (-escorregaC / escorrega) * forca,
    escorrega,
    uso: escorrega / pico,
  };
}

/**
 * O rastro pneumático, em metros.
 *
 * A força lateral não nasce no meio da pisada: nasce atrás, e é esse braço
 * que devolve o volante para o centro sozinho. Quando o pneu começa a
 * deslizar, o rastro ENCOLHE — o volante fica leve antes de o carro largar,
 * e é esse aviso na mão que separa dirigir de adivinhar.
 */
export function rastroPneumatico(escorrega, pico, comprimentoDaPisada) {
  const alivio = limitar(1 - escorrega / (pico * 1.9), 0, 1);
  return comprimentoDaPisada * (0.14 + 0.5 * alivio);
}
