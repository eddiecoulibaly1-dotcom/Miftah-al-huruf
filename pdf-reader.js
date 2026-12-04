/* Offline-first PDF reader for the bundled technical PDF.
 * PDF.js runtime and worker are copied into www/vendor/pdfjs by CI.
 * OCR is deliberately not simulated: scanned pages are labelled for OCR.
 */
(function(root){
  "use strict";
  const PDF_URL="./assets/technique.pdf";
  const PDF_MODULE="./vendor/pdfjs/pdf.mjs";
  const WORKER_URL="./vendor/pdfjs/pdf.worker.mjs";
  const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const isArabic=s=>/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(s||"");
  function pageText(items){
    return (Array.isArray(items)?items:[]).map(item=>(typeof item.str==="string"?item.str:"")+(item.hasEOL?"\n":"")).join("");
  }
  function statusFor(text){return !String(text||"").trim()?"scanned":"pdf-text-layer";}
  let pdf=null, page=1, scale=1.25, pages=[], busy=false, store=null;
  function mount(){
    if(document.getElementById("miftah-pdf-launch"))return;
    const style=document.createElement("style");
    style.textContent=`
      #miftah-pdf-launch{position:fixed;right:16px;bottom:86px;z-index:9000;background:#b58a45;color:#17130d;border:0;border-radius:999px;padding:12px 17px;font-weight:700;box-shadow:0 4px 18px #0004}
      #miftah-pdf-panel{position:fixed;inset:3vh 2vw;z-index:9001;background:#101820;color:#f5f0e6;border:1px solid #8d744e;border-radius:16px;display:none;grid-template-rows:auto auto 1fr;overflow:hidden;box-shadow:0 10px 40px #0009}
      #miftah-pdf-panel.open{display:grid}#miftah-pdf-panel button,#miftah-pdf-panel input{font:inherit}
      .mp-head,.mp-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px;border-bottom:1px solid #ffffff24}
      .mp-head strong{margin-right:auto}.mp-tools button,.mp-head button{border:1px solid #8d744e;background:#263440;color:inherit;border-radius:8px;padding:7px 10px}
      .mp-tools input{min-width:100px;flex:1;padding:8px;border-radius:8px;border:1px solid #8d744e;background:#fff;color:#111}
      .mp-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:0}
      .mp-original,.mp-text{overflow:auto;padding:12px;min-width:0}.mp-original{background:#26313a;text-align:center}
      .mp-original canvas{max-width:100%;height:auto;background:white}.mp-text{background:#f8f5ee;color:#201c17}
      .mp-content{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.9;user-select:text;font-size:18px}
      .mp-content[dir=rtl]{text-align:right;font-family:serif}.mp-meta{font-size:12px;color:#8b6b37;margin-bottom:8px}
      .mp-status{padding:5px 10px;font-size:12px;color:#e6c98f}
      @media(max-width:720px){#miftah-pdf-panel{inset:1vh 1vw}.mp-body{grid-template-columns:1fr;grid-template-rows:minmax(180px,42%) 1fr}.mp-original,.mp-text{padding:8px}.mp-content{font-size:17px}}
    `;
    document.head.appendChild(style);
    const launch=document.createElement("button");launch.id="miftah-pdf-launch";launch.type="button";launch.textContent="Lire le PDF technique";
    launch.addEventListener("click",open);
    const panel=document.createElement("section");panel.id="miftah-pdf-panel";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Lecteur PDF technique");
    panel.innerHTML=`
      <div class="mp-head"><strong>Document technique · PDF original / texte</strong><button type="button" data-action="close" aria-label="Fermer">Fermer ✕</button></div>
      <div><div class="mp-tools">
        <button data-action="prev">‹</button><span id="mp-page">1 / —</span><button data-action="next">›</button>
        <button data-action="original">PDF</button><button data-action="text">Texte</button>
        <button data-action="smaller">A−</button><button data-action="larger">A+</button>
        <input id="mp-search" type="search" placeholder="Rechercher dans le PDF" aria-label="Rechercher dans le PDF"><button data-action="search">Chercher</button>
        <button data-action="copy">Copier le texte</button>
      </div><div class="mp-status" id="mp-status" role="status" aria-live="polite">Chargement…</div></div>
      <div class="mp-body"><div class="mp-original" id="mp-canvas"></div><div class="mp-text"><div class="mp-meta" id="mp-meta"></div><div class="mp-content" id="mp-content" tabindex="0"></div></div></div>`;
    panel.addEventListener("click",e=>{const a=e.target.closest("[data-action]");if(a)act(a.dataset.action)});
    document.body.append(launch,panel);
  }
  function say(message){const el=document.getElementById("mp-status");if(el)el.textContent=message}
  async function open(){
    mount();const panel=document.getElementById("miftah-pdf-panel");panel.classList.add("open");
    if(pdf)return;
    if(busy)return;busy=true;
    try{
      const mod=await import(PDF_MODULE);mod.GlobalWorkerOptions.workerSrc=WORKER_URL;
      const loading=mod.getDocument({url:PDF_URL});pdf=await loading.promise;
      store=root.MiftahPdfStore?root.MiftahPdfStore.create():null;
      document.getElementById("mp-page").textContent="1 / "+pdf.numPages;
      await showPage(1);say("PDF chargé localement · "+pdf.numPages+" pages");
    }catch(error){say("Impossible d’ouvrir le PDF : "+(error.message||error));}
    finally{busy=false}
  }
  async function showPage(n){
    if(!pdf)return;page=Math.max(1,Math.min(pdf.numPages,n));say("Lecture de la page "+page+"…");
    const p=await pdf.getPage(page);const viewport=p.getViewport({scale});
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await p.render({canvasContext:ctx,viewport}).promise;
    const host=document.getElementById("mp-canvas");host.replaceChildren(canvas);
    let text="";
    try{text=pageText((await p.getTextContent()).items)}catch(e){say("Extraction texte impossible sur la page "+page)}
    const content=document.getElementById("mp-content");content.textContent=text||"Cette page ne contient pas de couche texte exploitable. Une reconnaissance OCR arabe/français est nécessaire ; aucun texte n’est inventé.";
    content.dir=isArabic(text)?"rtl":"auto";
    document.getElementById("mp-meta").textContent=text.trim()?"Couche texte PDF · texte sélectionnable":"Page image/scannée · OCR non exécuté";
    document.getElementById("mp-page").textContent=page+" / "+pdf.numPages;
    if(store&&text.trim()){try{await store.savePage("technique-pdf",page,{text,status:"text",origin:"pdf-text-layer",confidence:null})}catch(e){say("Lecture OK ; sauvegarde locale indisponible : "+e.message);return}}
    say(text.trim()?"Texte extrait et sauvegardé localement si IndexedDB est disponible.":"Page sans couche texte : conserver l’original et lancer ultérieurement l’OCR.");
  }
  async function search(){
    const q=document.getElementById("mp-search").value.trim();if(!q||!pdf)return;
    say("Recherche dans les pages…");
    for(let n=1;n<=pdf.numPages;n++){
      const p=await pdf.getPage(n),t=pageText((await p.getTextContent()).items);
      if(t.toLocaleLowerCase().includes(q.toLocaleLowerCase())){await showPage(n);say("Occurrence trouvée page "+n);return}
    }
    say("Aucune occurrence dans la couche texte. Les pages scannées ne sont pas encore indexées par OCR.");
  }
  async function act(action){
    if(action==="close"){document.getElementById("miftah-pdf-panel").classList.remove("open");return}
    if(action==="prev")return showPage(page-1);
    if(action==="next")return showPage(page+1);
    if(action==="search")return search();
    const content=document.getElementById("mp-content");
    if(action==="copy"){try{await navigator.clipboard.writeText(content.textContent);say("Texte copié")}catch(_){say("Sélectionnez le texte puis utilisez Copier.")}}
    if(action==="larger")content.style.fontSize=(parseInt(getComputedStyle(content).fontSize,10)+1)+"px";
    if(action==="smaller")content.style.fontSize=Math.max(12,parseInt(getComputedStyle(content).fontSize,10)-1)+"px";
    if(action==="original")document.getElementById("mp-canvas").scrollIntoView({block:"nearest"});
    if(action==="text")content.focus();
  }
  root.MiftahPdfReader=Object.freeze({mount,pageText,statusFor,isArabic,open});
  if(typeof document!=="undefined"){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();}
})(typeof globalThis!=="undefined"?globalThis:this);
