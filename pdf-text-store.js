/* Local persistence for extracted PDF text and user corrections.
 * OCR/source text and manual corrections remain separate records.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports) module.exports=api;
  if(root) root.MiftahPdfStore=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  const DB_NAME="miftah-pdf-library", DB_VERSION=1;
  function pageKey(documentId,page){
    if(typeof documentId!=="string"||!documentId.trim()) throw new TypeError("Identifiant de document requis");
    if(!Number.isInteger(page)||page<1) throw new TypeError("Numéro de page invalide");
    return documentId.trim()+":"+page;
  }
  function pageRecord(documentId,page,result){
    if(!result||typeof result.text!=="string") throw new TypeError("Résultat texte invalide");
    return {key:pageKey(documentId,page),documentId:documentId.trim(),page,text:result.text,
      status:typeof result.status==="string"?result.status:"unverified",
      origin:typeof result.origin==="string"?result.origin:"unknown",
      confidence:Number.isFinite(result.confidence)?result.confidence:null,
      updatedAt:new Date().toISOString()};
  }
  function openDatabase(indexedDB){
    if(!indexedDB) return Promise.reject(new Error("IndexedDB indisponible sur cet appareil"));
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(DB_NAME,DB_VERSION);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains("pages")) db.createObjectStore("pages",{keyPath:"key"});
        if(!db.objectStoreNames.contains("corrections")) db.createObjectStore("corrections",{keyPath:"key"});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error("Ouverture IndexedDB impossible"));
      request.onblocked=()=>reject(new Error("Mise à niveau IndexedDB bloquée par un autre onglet"));
    });
  }
  function requestResult(request){
    return new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result??null);
      request.onerror=()=>reject(request.error||new Error("Opération IndexedDB échouée"));
    });
  }
  // Register transaction listeners immediately: IndexedDB may complete a
  // transaction in the same task in which the final request succeeds.
  function watchTransaction(tx){
    return new Promise((resolve,reject)=>{
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||new Error("Transaction IndexedDB échouée"));
      tx.onabort=()=>reject(tx.error||new Error("Transaction IndexedDB annulée"));
    });
  }
  async function withStore(indexedDB,name,mode,operation){
    const db=await openDatabase(indexedDB);
    try{
      const tx=db.transaction(name,mode);
      const completed=watchTransaction(tx);
      let result;
      try{
        result=await operation(tx.objectStore(name));
      }catch(error){
        try{tx.abort();}catch(_){}
        try{await completed;}catch(_){}
        throw error;
      }
      await completed;
      return result;
    }finally{db.close();}
  }
  function create(options={}){
    const idb=options.indexedDB||(typeof indexedDB!=="undefined"?indexedDB:null);
    return Object.freeze({
      savePage(documentId,page,result){
        const record=pageRecord(documentId,page,result);
        return withStore(idb,"pages","readwrite",store=>requestResult(store.put(record))).then(()=>record);
      },
      getPage(documentId,page){
        const key=pageKey(documentId,page);
        return withStore(idb,"pages","readonly",store=>requestResult(store.get(key)));
      },
      saveCorrection(documentId,page,text){
        const key=pageKey(documentId,page);
        if(typeof text!=="string") return Promise.reject(new TypeError("Correction textuelle invalide"));
        const record={key,documentId:documentId.trim(),page,text,updatedAt:new Date().toISOString()};
        return withStore(idb,"corrections","readwrite",store=>requestResult(store.put(record))).then(()=>record);
      },
      getCorrection(documentId,page){
        return withStore(idb,"corrections","readonly",store=>requestResult(store.get(pageKey(documentId,page))));
      }
    });
  }
  return Object.freeze({pageKey,pageRecord,watchTransaction,create});
});
