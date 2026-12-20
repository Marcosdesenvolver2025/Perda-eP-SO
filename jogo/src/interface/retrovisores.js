// OS TRÊS RETROVISORES.
//
// Espelho de verdade, não figurinha. O que aparece em cada um é o mundo
// renderizado OUTRA VEZ, com uma câmera posta onde o espelho está e virada
// para trás — mesmo céu, mesmo chão, mesmos prédios, mesmo trânsito, mesmo
// carro. Se um carro encosta atrás, ele aparece no espelho porque ele está
// atrás, e não porque alguém programou um carrinho de mentira para passar ali.
//
// Três coisas que o espelho de verdade exige e que são fáceis de errar:
//
//   1. A IMAGEM É ESPELHADA. A câmera olha para trás; o que está à SUA esquerda
//      cai à direita dessa câmera. No espelho ele tem que voltar para a
//      esquerda — por isso a imagem é colada com a escala horizontal invertida.
//      Sem isso o espelho é uma janela traseira, não um espelho, e quem usa
//      para manobrar vai para o lado errado.
//
//   2. OS ESPELHOS DE PORTA SÃO APONTADOS PARA FORA. Um espelho de porta não
//      olha reto para trás: ele abre uns 19° para o lado, senão só mostra a
//      lateral do próprio carro. E mostra um pedaço do próprio carro de
//      propósito: é essa referência que faz a baliza funcionar.
//
//   3. CUSTA CARO. São três cenas a mais por quadro. Por isso a resolução é
//      pequena, o alcance é curto, só um espelho é refeito por quadro (os
//      outros dois mostram o quadro anterior, e ninguém percebe), e no ajuste
//      de qualidade baixa eles desligam e viram vidro escuro.

import { criarCamera, atualizarBase } from '../motor/camera.js';
import { Ceu } from '../motor/ceu.js';
import { Terreno } from '../motor/terreno.js';
import { Cena, desenharSombras, desenharLuzes } from '../motor/cena.js';

/**
 * Quanto os espelhos de porta abrem para fora, em radianos (~14°).
 *
 * Não é o ângulo "certo" de um espelho de rua — é o que faz a lataria do
 * próprio carro ocupar a beira de dentro do espelho. Aberto demais, o espelho
 * mostra só a pista e deixa de servir para encostar; fechado demais, vira
 * janela traseira. Em 0,24 rad a traseira do carro entra ocupando uns 18% da
 * largura, que é a régua que a baliza precisa.
 */
const ABERTURA_DA_PORTA = 0.24;

/** Até onde o espelho enxerga. Mais que isso vira sujeira de um pixel. */
const ALCANCE = 95;

/** Resolução de cada espelho, em pixels, por nível de qualidade. */
const RESOLUCAO = {
  alta: { central: [340, 92], porta: [176, 200] },
  media: { central: [236, 64], porta: [124, 142] },
  // Espelho apagado não é "modo econômico": é a manobra sem a ferramenta da
  // manobra. Em qualidade baixa ele continua vivo, em meia resolução e com
  // metade da cadência — perto de um oitavo do custo do nível alto.
  baixa: { central: [168, 46], porta: [88, 100] },
};

const ORDEM = ['central', 'esquerdo', 'direito'];

export class Retrovisores {
  constructor() {
    this.espelhos = {};
    for (const nome of ORDEM) {
      const tela = document.createElement('canvas');
      this.espelhos[nome] = {
        tela,
        ctx: tela.getContext('2d', { alpha: false }),
        terreno: new Terreno(),
        pronto: false,
      };
    }
    this.cena = new Cena();
    this.ceu = new Ceu();
    this.camera = criarCamera();
    this.vez = 0;
    this.ligados = false;
    this.pulandoQuadro = false;
  }

  /**
   * Refaz UM dos três espelhos (rodízio) e deixa os três prontos para colar.
   *
   * @param montarQuadro (partida, camera, opcoes) => { instancias, sombras, luzes }
   */
  atualizar(partida, cameraBase, arranjo, montarQuadro, qualidade) {
    const resolucao = RESOLUCAO[qualidade] === undefined
      ? RESOLUCAO.alta : RESOLUCAO[qualidade];
    this.ligados = !!resolucao && !!arranjo.retrovisores;
    if (!this.ligados) return;

    // Em qualidade baixa, um quadro sim, um não: os três continuam colados na
    // moldura (a imagem do rodízio anterior fica lá), só se refazem mais
    // devagar. Dez atualizações por segundo ainda é espelho.
    if (qualidade === 'baixa') {
      this.pulandoQuadro = !this.pulandoQuadro;
      if (this.pulandoQuadro) return;
    }

    // Um por quadro, em rodízio. A 60 quadros cada espelho se refaz 20 vezes
    // por segundo — mais do que o olho pede de uma imagem de 2 cm de tela, e um
    // terço do custo de refazer os três.
    const nome = ORDEM[this.vez % ORDEM.length];
    this.vez++;
    const medida = nome === 'central' ? resolucao.central : resolucao.porta;
    this.pintar(nome, medida, partida, cameraBase, montarQuadro);
  }

  pintar(nome, [largura, altura], partida, cameraBase, montarQuadro) {
    const espelho = this.espelhos[nome];
    if (espelho.tela.width !== largura || espelho.tela.height !== altura) {
      espelho.tela.width = largura;
      espelho.tela.height = altura;
      // O chão do espelho é desenhado pixel a pixel como o da tela grande, só
      // que num quarto da resolução dele: num retângulo deste tamanho a
      // diferença não aparece e o custo cai para um dezesseis avos.
      espelho.terreno.redimensionar(Math.max(2, Math.round(largura * 0.5)),
        Math.max(2, Math.round(altura * 0.5)));
    }

    const camera = this.montarCamera(nome, partida, cameraBase, largura / altura);
    const ctx = espelho.ctx;
    const ambiente = partida.ambiente;

    this.ceu.desenhar(ctx, camera, ambiente, 0);
    espelho.terreno.desenhar(ctx, camera, partida.mapa, ambiente, null);

    const { instancias, sombras, luzes } = montarQuadro(partida, camera, {
      alcance: ALCANCE,
      // O próprio carro entra: no espelho de porta é a lateral dele que serve
      // de régua para encostar, e no central é a traseira que diz onde ele
      // acaba. Espelho sem o próprio carro não serve para manobrar.
      incluirJogador: true,
    });
    desenharSombras(ctx, camera, sombras, ambiente, largura, altura);
    this.cena.montar(camera, instancias, ambiente, largura, altura);
    this.cena.pintar(ctx);
    desenharLuzes(ctx, camera, luzes, largura, altura);

    espelho.pronto = true;
  }

  /** Onde cada espelho está e para onde ele olha. */
  montarCamera(nome, partida, cameraBase, aspecto) {
    const carro = partida.carro;
    const f = carro.ficha;
    const c = this.camera;
    const a = carro.angulo;
    const sen = Math.sin(a), cos = Math.cos(a);
    // frente(a) = (-sen, -cos); direita(a) = (cos, -sen).
    const meiaLargura = (f.largura || 1.72) / 2;
    const comprimento = f.comprimento || 4.5;

    c.aspecto = aspecto;
    c.inclinacao = -0.055 - carro.inclinacao * 0.5;

    if (nome === 'central') {
      // Pendurado no teto, na linha do motorista, olhando reto para trás pela
      // janela traseira. Abertura estreita: espelho interno mostra pouca coisa.
      c.x = carro.x - sen * (comprimento * 0.06);
      c.z = carro.z - cos * (comprimento * 0.06);
      c.y = (f.altura || 1.45) * 0.93;
      c.guinada = a + Math.PI;
      c.fov = 2 * Math.atan(Math.tan(0.52) / Math.max(1, aspecto));
    } else {
      const lado = nome === 'esquerdo' ? 1 : -1;   // +1 = esquerda do carro
      // esquerda(a) = (-cos, sen); direita(a) = (cos, -sen).
      const fora = meiaLargura + 0.16;
      c.x = carro.x - lado * cos * fora - sen * (comprimento * 0.16);
      c.z = carro.z + lado * sen * fora - cos * (comprimento * 0.16);
      c.y = (f.altura || 1.45) * 0.78;
      // Olhando para trás, aumentar a guinada varre para a DIREITA do carro —
      // daí o menos para o espelho esquerdo abrir para a esquerda.
      c.guinada = a + Math.PI - lado * ABERTURA_DA_PORTA;
      c.fov = 2 * Math.atan(Math.tan(0.46) / Math.max(1, aspecto));
    }

    // O tremor da batida sacode o espelho junto: espelho parado com a tela
    // tremendo denuncia que ele é um adesivo.
    if (cameraBase.tremor > 0.001) {
      c.x += (Math.random() - 0.5) * cameraBase.tremor * 0.2;
      c.inclinacao += (Math.random() - 0.5) * cameraBase.tremor * 0.03;
    }
    c.modo = 'retrovisor';
    atualizarBase(c);
    return c;
  }

  // -------------------------------------------------------------------------

  /** Cola os três espelhos na tela, cada um dentro da sua moldura. */
  desenhar(ctx, arranjo, tons) {
    const r = arranjo.retrovisores;
    if (!r) return;
    this.moldura(ctx, r.central, 'central', tons, 0);
    this.moldura(ctx, r.esquerdo, 'esquerdo', tons, 1);
    this.moldura(ctx, r.direito, 'direito', tons, -1);
  }

  /**
   * Uma moldura com o espelho dentro.
   *
   * `lado` diz de que lado fica a haste: +1 cola a haste à esquerda (espelho da
   * porta esquerda), -1 à direita, 0 pendura do teto (o central).
   */
  moldura(ctx, caixa, nome, tons, lado) {
    const l = caixa.largura;
    const a = caixa.altura;
    const x = caixa.x - l / 2;
    const y = caixa.y;
    const canto = Math.min(l, a) * 0.18;

    ctx.save();

    // A haste, desenhada antes para a moldura cobrir o encaixe.
    ctx.strokeStyle = tons.plasticoSombra;
    ctx.lineWidth = Math.max(3, Math.min(l, a) * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (lado === 0) {
      ctx.moveTo(caixa.x, y + a * 0.2);
      ctx.lineTo(caixa.x, -a);
    } else {
      ctx.moveTo(x + (lado > 0 ? l * 0.2 : l * 0.8), y + a * 0.55);
      ctx.lineTo(x + (lado > 0 ? -l * 0.45 : l * 1.45), y + a * 0.75);
    }
    ctx.stroke();

    // Corpo da moldura.
    ctx.fillStyle = tons.plastico;
    ctx.beginPath();
    arredondado(ctx, x - l * 0.045, y - a * 0.05, l * 1.09, a * 1.1, canto * 1.15);
    ctx.fill();

    // O vidro.
    ctx.save();
    ctx.beginPath();
    arredondado(ctx, x, y, l, a, canto);
    ctx.clip();

    const espelho = this.espelhos[nome];
    if (this.ligados && espelho.pronto) {
      // ESPELHADO: a escala -1 no eixo x é o espelho inteiro. Ver o comentário
      // do começo do arquivo.
      ctx.save();
      ctx.translate(x + l, y);
      ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(espelho.tela, 0, 0, l, a);
      ctx.restore();
    } else {
      // Qualidade baixa: vidro escuro, sem imagem. Melhor um espelho apagado
      // que um jogo aos trancos.
      const g = ctx.createLinearGradient(x, y, x + l, y + a);
      g.addColorStop(0, '#20262e');
      g.addColorStop(1, '#101419');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, l, a);
    }

    // Brilho de vidro atravessado, bem de leve.
    const brilho = ctx.createLinearGradient(x, y, x + l * 0.6, y + a);
    brilho.addColorStop(0, 'rgba(226,238,250,0.16)');
    brilho.addColorStop(0.45, 'rgba(226,238,250,0.03)');
    brilho.addColorStop(1, 'rgba(226,238,250,0)');
    ctx.fillStyle = brilho;
    ctx.fillRect(x, y, l, a);
    ctx.restore();

    // Friso do vidro.
    ctx.strokeStyle = 'rgba(12,16,20,0.9)';
    ctx.lineWidth = Math.max(1.5, Math.min(l, a) * 0.035);
    ctx.beginPath();
    arredondado(ctx, x, y, l, a, canto);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(236,244,255,0.22)';
    ctx.lineWidth = Math.max(1, Math.min(l, a) * 0.018);
    ctx.beginPath();
    arredondado(ctx, x - l * 0.045, y - a * 0.05, l * 1.09, a * 1.1, canto * 1.15);
    ctx.stroke();
    ctx.restore();
  }
}

function arredondado(ctx, x, y, largura, altura, raio) {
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
