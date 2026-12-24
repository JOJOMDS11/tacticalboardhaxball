const DB_NAME='jojo-haxball-replay-studio',DB_VERSION=2,GALLERY='gallery',FILES='replay-files';
function openDatabase(){
  if(typeof indexedDB==='undefined')return Promise.reject(new Error('Este navegador não oferece armazenamento local IndexedDB.'));
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,DB_VERSION);
    request.onupgradeneeded=()=>{
      const db=request.result;
      let gallery;
      if(!db.objectStoreNames.contains(GALLERY)){
        gallery=db.createObjectStore(GALLERY,{keyPath:'id'});
        gallery.createIndex('createdAt','createdAt',{unique:false});
        gallery.createIndex('fileHash','fileHash',{unique:false});
      }else{
        gallery=request.transaction.objectStore(GALLERY);
        if(!gallery.indexNames.contains('fileHash'))gallery.createIndex('fileHash','fileHash',{unique:false});
      }
      if(!db.objectStoreNames.contains(FILES))db.createObjectStore(FILES,{keyPath:'hash'});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error('Não foi possível abrir a galeria.'));
  });
}
function requestValue(request){
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error('Falha no armazenamento local.'));
  });
}
function transactionDone(tx,errorText){
  return new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error||new Error(errorText));
    tx.onabort=()=>reject(tx.error||new Error(errorText));
  });
}
export async function listReplayGallery(limit=100){
  const db=await openDatabase();
  try{
    const rows=await requestValue(db.transaction(GALLERY,'readonly').objectStore(GALLERY).getAll());
    return(rows||[]).sort((a,b)=>Number(b.createdAt)-Number(a.createdAt)).slice(0,limit);
  }finally{db.close();}
}
export async function getReplayGalleryItem(id){
  const db=await openDatabase();
  try{
    const row=await requestValue(db.transaction(GALLERY,'readonly').objectStore(GALLERY).get(String(id)));
    if(!row)return null;
    if(row.fileHash){
      const record=await requestValue(db.transaction(FILES,'readonly').objectStore(FILES).get(String(row.fileHash)));
      row.replayFile=record?.blob||null;
    }
    return row;
  }finally{db.close();}
}
export async function saveReplayGalleryItem(item,limit=30){
  const isGif=item?.kind==='gif'&&item.gif instanceof Blob&&item.gif.size>0;
  if(!item||!item.id||(!isGif&&(!item.image||!item.fileHash||!item.replayFile))){
    throw new Error('A captura precisa incluir os dados necessários para a Galeria.');
  }
  const db=await openDatabase();
  try{
    const tx=db.transaction([GALLERY,FILES],'readwrite');
    const gallery=tx.objectStore(GALLERY),files=tx.objectStore(FILES);
    let overLimit=false;
    const rows=gallery.getAll();
    rows.onsuccess=()=>{
      if((rows.result||[]).length>=Math.max(1,Number(limit)||30)){
        overLimit=true;tx.abort();return;
      }
      if(isGif){
        gallery.put({...item,kind:'gif'});
        return;
      }
      const existing=files.get(String(item.fileHash));
      existing.onsuccess=()=>{
        if(!existing.result)files.put({hash:String(item.fileHash),blob:item.replayFile,filename:item.filename||'replay.hbr2',savedAt:Date.now()});
        const {replayFile,...metadata}=item;
        gallery.put(metadata);
      };
      existing.onerror=()=>tx.abort();
    };
    rows.onerror=()=>tx.abort();
    try{await transactionDone(tx,'Não foi possível salvar a captura na Galeria.');}
    catch(error){
      if(overLimit)throw new Error('A galeria atingiu o limite. Exclua uma captura antes de salvar outra.');
      throw error;
    }
    return item;
  }finally{db.close();}
}
export async function updateReplayGalleryItem(id,patch={}){
  const db=await openDatabase();
  try{
    const tx=db.transaction(GALLERY,'readwrite'),store=tx.objectStore(GALLERY);
    const get=store.get(String(id));
    get.onsuccess=()=>{
      if(!get.result)return;
      store.put({...get.result,...patch,id:String(id)});
    };
    await transactionDone(tx,'Não foi possível atualizar a captura na Galeria.');
  }finally{db.close();}
}
export async function deleteReplayGalleryItem(id){
  const db=await openDatabase();
  try{
    const tx=db.transaction([GALLERY,FILES],'readwrite');
    const gallery=tx.objectStore(GALLERY),files=tx.objectStore(FILES),get=gallery.get(String(id));
    get.onsuccess=()=>{
      const row=get.result;if(!row){return;}
      gallery.delete(String(id));
      if(row.fileHash){
        const count=gallery.index('fileHash').count(String(row.fileHash));
        count.onsuccess=()=>{if(count.result===0)files.delete(String(row.fileHash));};
      }
    };
    await transactionDone(tx,'Não foi possível excluir a captura da Galeria.');
  }finally{db.close();}
}
