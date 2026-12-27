const root=document.getElementById('challenge-app');
if(root){
  const button=document.getElementById('challengeTabButton');
  let frame=null;
  const isOpen=()=>{const tab=root.closest('#challenge-tab');return Boolean(tab&&!tab.hidden&&tab.classList.contains('active'))};
  const mount=()=>{
    if(frame?.isConnected)return;
    root.replaceChildren();
    frame=document.createElement('iframe');
    frame.title='Desafio Haxball';
    frame.loading='eager';
    frame.referrerPolicy='same-origin';
    frame.allow='identity-credentials-get';
    frame.style.cssText='display:block;width:100%;height:700px;min-height:0;border:0;border-radius:10px;background:#17151c';
    const params=new URLSearchParams(location.search);
    const testMode=params.has('challengeE2E');
    const mobileDevice=!params.has('desktop')&&(window.matchMedia('(pointer: coarse)').matches||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(window.matchMedia('(max-width: 767px)').matches&&window.matchMedia('(hover: none)').matches));
    // In E2E, use a local-origin mock endpoint intercepted by Playwright. Never call the live VPS.
    const rankingApi=testMode?location.origin:String(window.__CHALLENGE_API_BASE__||'').replace(/\/$/,'');
    const challengePage='/desafio-v13.html';
    frame.dataset.variant=mobileDevice?'mobile':'desktop';
    frame.src=challengePage+'?embed=1'+(testMode?'&challengeE2E=1':'')+(rankingApi?'&api='+encodeURIComponent(rankingApi):'');
    frame.addEventListener('load',()=>{root.dataset.challengeReady='true';const fit=()=>{try{const height=frame.contentDocument?.body?.scrollHeight||0;if(height)frame.style.height=(height+16)+'px'}catch(_){}};fit();if(frame.contentDocument?.body&&'ResizeObserver'in window){const observer=new ResizeObserver(fit);observer.observe(frame.contentDocument.body)}window.addEventListener('resize',fit);},{once:true});
    root.dataset.challengeReady='loading';
    root.append(frame);
  };
  button?.addEventListener('click',mount);
  const leaveWarning='Seu progresso no Desafio será perdido. Deseja sair mesmo assim?';
  window.addEventListener('beforeunload',event=>{if(isOpen()){event.preventDefault();event.returnValue=''}});
  document.addEventListener('click',event=>{
    const tab=event.target?.closest?.('.tab[data-tab]');
    if(!tab||tab.dataset.tab==='challenge'||!isOpen())return;
    if(!window.confirm(leaveWarning)){event.preventDefault();event.stopImmediatePropagation();}
  },true);
}