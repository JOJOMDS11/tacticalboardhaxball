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
    frame.style.cssText='display:block;width:100%;height:1120px;min-height:900px;border:0;border-radius:10px;background:#17151c';
    const testMode=new URLSearchParams(location.search).has('challengeE2E');
    frame.src='/desafio-v10.html?embed=1'+(testMode?'&challengeE2E=1':'');
    frame.addEventListener('load',()=>{root.dataset.challengeReady='true';},{once:true});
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