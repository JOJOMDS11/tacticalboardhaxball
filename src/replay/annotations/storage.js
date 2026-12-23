const DB_NAME='jojo-haxball-replay-studio',DB_VERSION=1,STORE='gallery';
function openDatabase(){
  if(typeof indexedDB==='undefined')return Promise.reject(new Error('Este navegador não oferece armazenamento local IndexedDB.'));
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,DB_VERSION);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE)){const store=db.createObjectStore(STORE,{keyPath:'id'});store.createIndex('createdAt','createdAt',{unique:false});}};
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Não foi possível abrir a galeria.'));
  });
}
function requestValue(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Falha no armazenamento local.'));});}
export async function listReplayGallery(limit=100){const db=await openDatabase();try{const rows=await requestValue(db.transaction(STORE,'readonly').objectStore(STORE).getAll());return(rows||[]).sort((a,b)=>Number(b.createdAt)-Number(a.createdAt)).slice(0,limit);}finally{db.close();}}
export async function getReplayGalleryItem(id){const db=await openDatabase();try{return await requestValue(db.transaction(STORE,'readonly').objectStore(STORE).get(String(id)));}finally{db.close();}}
export async function saveReplayGalleryItem(item,limit=30){
  const db=await openDatabase();try{
    const rows=await requestValue(db.transaction(STORE,'readonly').objectStore(STORE).getAll());
    if((rows||[]).length>=Math.max(1,Number(limit)||30))throw new Error('A galeria atingiu o limite. Exclua uma captura antes de salvar outra.');
    const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(item);
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Não foi possível salvar a captura.'));tx.onabort=()=>reject(tx.error||new Error('O salvamento foi cancelado.'));});
    return item;
  }finally{db.close();}
}
export async function deleteReplayGalleryItem(id){
  const db=await openDatabase();try{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(String(id));
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Não foi possível excluir a captura.'));tx.onabort=()=>reject(tx.error||new Error('A exclusão foi cancelada.'));});
  }finally{db.close();}
}
