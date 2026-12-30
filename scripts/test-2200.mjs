import fs from 'node:fs';import assert from 'node:assert';
for(const f of ['public/desafio-v13.html','templates/desafio-base.html']){
 const s=fs.readFileSync(f,'utf8');
 assert(s.includes('patch2200'),'patch2200 '+f);
 assert(s.includes('#howToPlayButton{min-height:48px'),'como jogar compacto '+f);
 assert(s.includes("goRow.id='goRow2200'"),'go row no palco '+f);
 assert(s.includes("sliders.parentElement!==palco"),'sliders no palco '+f);
 assert(s.includes("palco.after(el)"),'historico ranking abaixo '+f);
 assert(s.includes('100dvh - 290px'),'campo visivel '+f);
 assert(s.includes('patch2150'),'base 2151 '+f);
}
for(const f of ['netlify.toml','vercel.json','public/_redirects','public/404.html','main.js'])
 assert(fs.existsSync(f),'base 2156 '+f);
console.log('test-2200 OK');
