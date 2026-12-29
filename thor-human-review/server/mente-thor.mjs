// Nuvem de termos da mente do THOR (só adm): frequência real nos textos
// dele (diário, respostas do inbox, dúvidas/opiniões do cofre).
const STOP = new Set(('a o e de da do das dos em no na nos nas um uma uns umas que eu tu ele ela isso esse essa este esta com sem por para pra pelo pela pelos pelas como mais menos muito pouco ja nao sim se ao aos as os ser foi foram era sao estou esta estao estava tenho tem tinha vou vai vamos meu minha teu tua dele dela nosso nossa quando onde quem qual quais porque por que entao mas ou tambem so ainda aqui ali la ai sobre entre depois antes durante cada todo toda todos todas outro outra outros outras mesmo mesma coisa coisas lance jogada jogo thor hoje ontem amanha vez vezes dia dias absorcao inbox concordancia probabilidade verdade corrige errado entendi ficou minha cabeça').split(' '));
export const normalizarTermo = s => String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export function termosDaMente(documentos=[], limite=60){
  const mapa=new Map();
  for(const doc of documentos){
    const texto=String(doc?.texto||''); if(!texto.trim()) continue;
    const palavras=normalizarTermo(texto).match(/[a-z][a-z0-9-]{2,}/g)||[];
    const vistos=new Set();
    for(const p of palavras){
      if(STOP.has(p)||/^\d+$/.test(p)) continue;
      const atual=mapa.get(p)||{termo:p,total:0,documentos:0,fontes:{},exemplos:[]};
      atual.total++;
      const fonte=doc.fonte||'outro'; atual.fontes[fonte]=(atual.fontes[fonte]||0)+1;
      if(!vistos.has(p)){atual.documentos++;vistos.add(p);
        if(atual.exemplos.length<3) atual.exemplos.push({fonte,data:doc.data||null,trecho:texto.replace(/\s+/g,' ').trim().slice(0,240)});}
      mapa.set(p,atual);
    }
  }
  return [...mapa.values()].filter(t=>t.total>=2)
    .sort((a,b)=>b.total-a.total||b.documentos-a.documentos||a.termo.localeCompare(b.termo))
    .slice(0,limite);
}
export function filtrarTema(documentos=[],tema=''){
  const alvo=normalizarTermo(tema).trim(); if(!alvo) return [];
  return documentos.filter(d=>normalizarTermo(d?.texto).includes(alvo))
    .map(d=>({fonte:d.fonte||'outro',data:d.data||null,avaliador:d.avaliador||null,
      trecho:String(d.texto||'').replace(/\s+/g,' ').trim().slice(0,360)}))
    .slice(0,30);
}
