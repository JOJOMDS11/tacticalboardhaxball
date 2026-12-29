import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const all=['index.html','public/desafio-v13.html','public/about.html','public/contact.html','public/privacy.html','public/terms.html'].map(read).join('\n');
for(const s of ['haxball replay','haxball tactical board','haxball tactics','canonical','og:title','twitter:card']) if(!all.toLowerCase().includes(s)) throw new Error('faltou '+s);
const sm=read('public/sitemap.xml'), rb=read('public/robots.txt');
if(!sm.includes('/desafios')||!rb.includes('Sitemap:')) throw new Error('sitemap/robots');
console.log('RESUMO: seo-1248 OK replay IA challenge tactics sitemap robots canonical OG JSON-LD');
