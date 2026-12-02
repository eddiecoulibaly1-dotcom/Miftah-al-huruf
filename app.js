/* Miftah al-Huruf — Final 1.0.0
   Local-first reader/calculator. Source-grounded: never invent missing corpus data.
*/
const ABJAD={ا:1,ب:2,ج:3,د:4,ه:5,و:6,ز:7,ح:8,ط:9,ي:10,ك:20,ل:30,م:40,ن:50,ص:60,ع:70,ف:80,ض:90,ق:100,ر:200,س:300,ت:400,ث:500,خ:600,ذ:700,ظ:800,غ:900,ش:1000};
const ELEMENTS={feu:'ا ه ط م ف س ذ',terre:'ب و ي ن ض ت ظ',air:'ج ز ك ص ق ث غ',eau:'د ح ل ع ر خ ش'};
const ELEMENT_LABEL={feu:'Feu',terre:'Terre',air:'Air',eau:'Eau'};
const LETTER_ELEMENT={}; Object.entries(ELEMENTS).forEach(([k,v])=>v.split(' ').forEach(c=>LETTER_ELEMENT[c]=k));
const PIVOT=2049;
const NORMALIZE_MAP={أ:'ا',إ:'ا',آ:'ا',ٱ:'ا',ة:'ه',ى:'ي',ؤ:'و',ئ:'ي'};
const HARAKAT=/[\u064B-\u065F\u0670\u06D6-\u06ED]/;
const PUNCT=/[\s.,;:!?،؛؟«»"'()\[\]{}\-–—_/0-9٠-٩]/;
const books={
 bourda:{name:'La Bourdah',ar:'البردة',dir:'assets/bourda',pages:87,source:'AL-Bourda_Cheikh Samba Diagne.pdf'},
 idrissiya:{name:'Les Noms Idrīsiyya',ar:'الروضة السندسية في الأسماء الإدريسية السهروردية',dir:'assets/idrissiya',pages:66,source:'34832145-الروضة-السندسية-في-الاسماء-الادريسية-السهرورية.pdf'},
 barhout:{name:'Livre Barhout',ar:'البرهتية / الجلجلوتية',dir:'assets/barhout',pages:34,source:'Livre Barhout(1).pdf'},
 djaldjaloutiya:{name:'Qassida Djaldjaloutiya — Samsam Barhout',ar:'الْقَصِيدَةُ الْجَلْجَلُوتِيَّةُ',dir:null,pages:1,textOnly:true,source:'Transcription intégrale fournie par l’utilisateur'},
 qasidas:{name:'Les trois Qasidas — Al-Burda, Al-Mudariyya et Al-Muhammadiyya',ar:'القصائد الثلاث',dir:null,pages:3,textOnly:true,source:'Transcription extraite de Al Bourda.docx'}
};
let OCR_INDEX=[]; let MANUAL_IDRISSIYA=[]; let MANUAL_DJALDJALOUTIYA=[]; let MANUAL_QASIDAS=[]; let TECH_TEXT=''; let searchCorpusPages=()=>[];
function getBookOCRCoverage(bookId,book,index=OCR_INDEX){
 const entries=Array.isArray(index)?index.filter(item=>item&&item.book===bookId):[];
 const manualEntries=bookId==='idrissiya'&&Array.isArray(MANUAL_IDRISSIYA)?MANUAL_IDRISSIYA:bookId==='djaldjaloutiya'&&Array.isArray(MANUAL_DJALDJALOUTIYA)?MANUAL_DJALDJALOUTIYA:bookId==='qasidas'&&Array.isArray(MANUAL_QASIDAS)?MANUAL_QASIDAS:[];
 const total=Number.isInteger(book?.pages)&&book.pages>0?book.pages:0;
 const byPage=new Map();
 for(const item of entries){
  if(!Number.isInteger(item.page)||item.page<1||item.page>total)continue;
  const current=byPage.get(item.page)||{hasText:false,nativeText:false,manualCover:false};
  const hasText=typeof item.text==='string'&&item.text.trim().length>0;
  current.hasText=current.hasText||hasText;
  current.nativeText=current.nativeText||(hasText&&item.extraction==='pdf-text-layer');
  current.manualCover=current.manualCover||(hasText&&item.extraction==='manual-cover-transcription');
  byPage.set(item.page,current);
 }
 for(const item of manualEntries){if(!Number.isInteger(item.page)||item.page<1||item.page>total)continue;const current=byPage.get(item.page)||{hasText:false,nativeText:false,manualCover:false,manualTranscription:false};current.hasText=current.hasText||String(item.text||'').trim().length>0;current.manualTranscription=String(item.text||'').trim().length>0;byPage.set(item.page,current)}
 const availablePages=[...byPage].filter(([,item])=>item.hasText).map(([page])=>page).sort((a,b)=>a-b);
 const missingPages=Array.from({length:total},(_,i)=>i+1).filter(page=>!byPage.has(page));
 const imageOnlyPages=[...byPage].filter(([,item])=>!item.hasText).map(([page])=>page).sort((a,b)=>a-b);
 return {indexAvailable:entries.length>0||manualEntries.length>0,total,available:availablePages.length,imageOnly:imageOnlyPages.length,missing:missingPages.length,missingPages,imageOnlyPages,availablePages,nativeText:[...byPage.values()].filter(item=>item.nativeText).length,manualCover:[...byPage.values()].filter(item=>item.manualCover).length,manualTranscription:[...byPage.values()].filter(item=>item.manualTranscription).length};
}
function formatBookOCRCoverage(bookId,book,index=OCR_INDEX){
 const coverage=getBookOCRCoverage(bookId,book,index);
 if(!coverage.indexAvailable)return book.pages+' pages · index texte indisponible';
 let label=coverage.available+'/'+coverage.total+' pages avec texte';
 if(coverage.imageOnly)label+=' · '+coverage.imageOnly+' image-only';
 if(coverage.missing)label+=' · '+coverage.missing+' pages absentes de l’index';
 if(coverage.nativeText)label+=' · '+coverage.nativeText+' couche PDF native';
 if(coverage.manualCover)label+=' · '+coverage.manualCover+' transcription manuelle de couverture';
 if(coverage.manualTranscription)label+=' · '+coverage.manualTranscription+' pages en transcription intégrale';
 return label;
}
const state={page:'home',book:null,p:1,text:'',query:'',searchMode:'phrase',chapterBook:null,chapterQuery:'',chapterCatalog:readLS('miftah-chapter-catalog',{}),readerTargetLine:null,readerScrollTarget:null,readerScrollObserver:null,normalize:true,shadda:false,theme:localStorage.getItem('miftah-theme')||'clair',bookmarks:readLS('miftah-bookmarks',[]),history:readLS('miftah-history',[]),translations:readLS('miftah-translations',{}),expert:readLS('miftah-expert',{date:'',time:'12:00',lat:'5.36',lon:'-4.01',tz:'0'}),ai:readLS('miftah-ai',{endpoint:'',model:'',key:''}),report:null,pageCorrections:readLS('miftah-page-corrections',{}),readerMode:readLS('miftah-reader-mode','image'),readerFontSize:readLS('miftah-reader-font-size',24),pdfDocMeta:null,importedPdfId:null,importedPdfPage:1,importedPdfMode:'text',pdfSelectedOcrWord:'',pdfSelectedOcrOccurrence:0,pdfSelectedOcrGeometryIndex:null,wordCorrectionTarget:null,pdfRenderGeneration:0,pdfOcrBusy:false,pdfSearchResults:[],pdfLibraryDocs:[],pageOCR:{},corpusOcrBusy:false,ocrPrepareBusy:false,ocrPrepareProgress:null};
function readLS(k,d){try{return JSON.parse(localStorage.getItem(k)||JSON.stringify(d))}catch{return d}}
function save(){localStorage.setItem('miftah-theme',state.theme);localStorage.setItem('miftah-bookmarks',JSON.stringify(state.bookmarks));localStorage.setItem('miftah-history',JSON.stringify(state.history));localStorage.setItem('miftah-translations',JSON.stringify(state.translations));localStorage.setItem('miftah-expert',JSON.stringify(state.expert));localStorage.setItem('miftah-ai',JSON.stringify(state.ai));localStorage.setItem('miftah-page-corrections',JSON.stringify(state.pageCorrections));localStorage.setItem('miftah-reader-mode',JSON.stringify(state.readerMode));localStorage.setItem('miftah-reader-font-size',JSON.stringify(state.readerFontSize));localStorage.setItem('miftah-chapter-catalog',JSON.stringify(state.chapterCatalog))}
function el(q){return document.querySelector(q)}
function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function norm(s){return [...String(s||'')].map(c=>NORMALIZE_MAP[c]||c).join('')}
function digitalRoot(n){return n?1+((n-1)%9):0}
function calc(input=state.text,normalize=true,shaddaTwice=false){
 const source=String(input||''); const s=normalize?norm(source):source; const details=[]; const unknown=[]; let prev=null;
 for(const c of [...s]){
  if(c==='ّ'){if(shaddaTwice&&prev)details.push({...prev,source:'shadda'});continue}
  if(HARAKAT.test(c)||PUNCT.test(c))continue;
  if(ABJAD[c]==null||!LETTER_ELEMENT[c]){unknown.push(c);continue}
  const d={c,v:ABJAD[c],e:LETTER_ELEMENT[c],source:'letter'}; details.push(d); prev=d;
 }
 const els={}; Object.keys(ELEMENTS).forEach(k=>{const a=details.filter(x=>x.e===k);els[k]={count:a.length,sum:a.reduce((n,x)=>n+x.v,0)}});
 const total=details.reduce((n,x)=>n+x.v,0), elementSum=Object.values(els).reduce((n,x)=>n+x.sum,0);
 const direct=[...s].reduce((n,c)=>n+(ABJAD[c]||0),0); const checks={direct:direct===total,element:elementSum===total,recompose:details.reduce((n,x)=>n+x.v,0)===total};
 const max=Math.max(...Object.values(els).map(x=>x.sum),0); const dom=Object.keys(els).filter(k=>els[k].sum===max&&max>0);
 return {input:s,details,letters:details.length,total,els,dom,unknown:[...new Set(unknown)],fused:total+PIVOT,root:digitalRoot(total+PIVOT),checks,verified:Object.values(checks).every(Boolean)};
}
function labelEl(k){return ELEMENT_LABEL[k]||k}
function toggleTheme(){state.theme=state.theme==='clair'?'sombre':'clair';save();render()}
function nav(p){state.page=p;state.wordCorrectionTarget=null;render()}
function isBookmarked(){return state.bookmarks.some(x=>x.book===state.book&&x.p===state.p)}
function toggleBookmark(){const i=state.bookmarks.findIndex(x=>x.book===state.book&&x.p===state.p);if(i>=0)state.bookmarks.splice(i,1);else state.bookmarks.push({book:state.book,p:state.p});save();render()}

async function runCorpusOCR() {
  if (state.corpusOcrBusy) return;
  // Bind this operation to its launching page; navigation must not redirect OCR writes.
  const bookId = state.book;
  const pageNo = state.p;
  const pageKey = bookId + '-' + pageNo;
  const book = books[bookId];
  if (!book) return;
  const targetVisible = () => state.page === 'reader' && state.book === bookId && state.p === pageNo;
  const updateProgress = value => {
    if (!targetVisible()) return;
    const label = el('#corpusOcrProgress');
    const bar = el('#corpusOcrBar');
    if (label) label.textContent = value.status;
    if (bar) {
      bar.style.display = 'block';
      bar.value = Math.round((value.progress || 0) * 100);
    }
  };
  state.corpusOcrBusy = true;
  render();
  try {
    const mod = await import('./pdf-reader.js');
    const src = book.dir + '/' + String(pageNo).padStart(3, '0') + '.jpg';
    const result = await mod.ocrImage(src, updateProgress);
    const record = await mod.saveCorpusOCR(bookId, pageNo, result);
    state.pageOCR[pageKey] = record;
    state.corpusOcrBusy = false;
    render();
  } catch (error) {
    state.corpusOcrBusy = false;
    try {
      const mod = await import('./pdf-reader.js');
      state.pageOCR[pageKey] = await mod.saveCorpusOCRFailure(bookId, pageNo, error);
    } catch {}
    render();
    if (targetVisible()) alert('OCR de la page impossible : ' + (error.message || error));
  }
}
async function prepareOCROffline(){if(state.ocrPrepareBusy)return;state.ocrPrepareBusy=true;state.ocrPrepareProgress={status:'Préparation PDF.js, moteur OCR et modèles arabe/français…',percent:0};render();try{const mod=await import('./pdf-reader.js');const report=await mod.prepareOfflineOCR(v=>{state.ocrPrepareProgress={status:v.status,percent:Math.round((v.progress||0)*100)};const label=el('#ocrPrepareProgress'),bar=el('#ocrPrepareBar');if(label)label.textContent=v.status;if(bar){bar.style.display='block';bar.value=state.ocrPrepareProgress.percent}});state.ocrPrepareBusy=false;state.ocrPrepareProgress={status:report.offlineReady?'Ressources PDF et OCR vérifiées pour un test hors connexion.':'OCR initialisé, mais hors connexion non confirmé. Ressources manquantes : '+report.missing.join(', '),percent:100};render()}catch(e){state.ocrPrepareBusy=false;state.ocrPrepareProgress={status:'Préparation OCR échouée : '+(e.message||e),percent:0};render()}}
function setReaderMode(mode){if(books[state.book]?.textOnly&&mode!=='text')return;if(!['image','text','scroll'].includes(mode))return;state.wordCorrectionTarget=null;state.readerMode=mode;if(mode==='scroll')state.readerScrollTarget=state.p;save();render()}
function changeReaderFont(delta){state.readerFontSize=Math.max(18,Math.min(42,state.readerFontSize+delta));save();render()}
async function saveReaderCorrection(){state.wordCorrectionTarget=null;const key=state.book+'-'+state.p;const value=el('#readerCorrection')?.value??'';const original=state.pageOCR[key]?.text||getPageMeta(state.book,state.p)?.text||'';state.pageCorrections[key]=value;let backupSaved=true;try{save()}catch{backupSaved=false}try{const mod=await import('./pdf-reader.js');state.pageOCR[key]=await mod.saveCorpusCorrection(state.book,state.p,value,original);alert(backupSaved?'Correction sauvegardée dans IndexedDB et la sauvegarde locale.':'Correction sauvegardée dans IndexedDB; la sauvegarde locale est pleine ou indisponible.')}catch(e){alert(backupSaved?'Correction sauvegardée uniquement dans la sauvegarde locale de l’app : '+e.message:'Échec des deux sauvegardes. Copiez le texte de correction avant de quitter : '+e.message)}render()}
function isSingleWordCorrectionToken(value) {
  return typeof value === 'string' && /^[\p{L}\p{M}\p{N}_'’\-]+$/u.test(value);
}
async function prepareWordCorrection(fieldId, context) {
  const field = el('#' + fieldId);
  if (!field) return;
  let range = null;
  const start = field.selectionStart;
  const end = field.selectionEnd;
  if (Number.isInteger(start) && Number.isInteger(end) && end > start) {
    const token = field.value.slice(start, end);
    if (isSingleWordCorrectionToken(token)) range = { start, end, token };
  }
  if (!range && context === 'pdf' && state.pdfSelectedOcrWord) {
    const core = await import('./pdf-reader-core.js');
    const found = core.findExactOCRTokenRange(field.value, state.pdfSelectedOcrWord, state.pdfSelectedOcrOccurrence);
    if (found) range = { ...found, token: state.pdfSelectedOcrWord };
  }
  if (!range) {
    alert('Sélectionnez exactement un mot dans le champ de transcription, puis relancez cette action. Les espaces et sélections de plusieurs mots ne sont pas acceptés.');
    return;
  }
  state.wordCorrectionTarget = {
    ...range,
    sourceText: field.value,
    fieldId,
    context,
    book: context === 'corpus' ? state.book : null,
    documentId: context === 'pdf' ? state.pdfDocMeta?.id : null,
    page: context === 'corpus' ? state.p : state.importedPdfPage
  };
  render();
  el('#wordCorrectionReplacement')?.focus();
}
function prepareReaderWordCorrection() {
  return prepareWordCorrection('readerCorrection', 'corpus');
}
function prepareImportedPdfWordCorrection() {
  return prepareWordCorrection('pdfPageCorrection', 'pdf');
}
function cancelWordCorrection() {
  state.wordCorrectionTarget = null;
  render();
}
function renderWordCorrectionPanel(context, fieldId, applyHandler) {
  const target = state.wordCorrectionTarget;
  const samePage = target && target.context === context && target.fieldId === fieldId &&
    (context === 'corpus'
      ? target.book === state.book && target.page === state.p
      : target.documentId === state.pdfDocMeta?.id && target.page === state.importedPdfPage);
  if (!samePage) return '';
  return '<section class="word-correction-panel" role="group" aria-label="Correction manuelle d’un mot"><p>Mot sélectionné : <strong dir="auto">' +
    esc(target.token) + '</strong></p><label class="field">Remplacement manuel (un seul mot)<input id="wordCorrectionReplacement" class="input" type="text" dir="auto" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Nouveau mot exact"></label><div class="actions"><button class="btn gold" type="button" onclick="' +
    applyHandler + '()">Appliquer à ce mot</button><button class="btn" type="button" onclick="cancelWordCorrection()">Annuler</button></div><small>Seul le mot sélectionné sera remplacé. Le texte OCR original et l’historique restent conservés. Vérifiez toujours le résultat sur le scan.</small></section>';
}
async function applyWordCorrection(fieldId, context, saveHandler) {
  const target = state.wordCorrectionTarget;
  const field = el('#' + fieldId);
  const matchesContext = target && target.fieldId === fieldId && target.context === context &&
    (context === 'corpus'
      ? target.book === state.book && target.page === state.p
      : target.documentId === state.pdfDocMeta?.id && target.page === state.importedPdfPage);
  if (!matchesContext || !field) {
    alert('La page a changé. Sélectionnez de nouveau le mot à corriger.');
    state.wordCorrectionTarget = null;
    render();
    return;
  }
  const replacement = el('#wordCorrectionReplacement')?.value ?? '';
  if (!isSingleWordCorrectionToken(replacement)) {
    alert('Saisissez un seul mot non vide, sans espace. La correction reste entièrement manuelle.');
    return;
  }
  if (field.value !== target.sourceText) {
    alert('Le texte a changé depuis la sélection. Sélectionnez de nouveau le mot pour éviter toute modification au mauvais endroit.');
    state.wordCorrectionTarget = null;
    render();
    return;
  }
  try {
    const core = await import('./pdf-reader-core.js');
    const result = core.replaceExactWordRange(field.value, target.start, target.end, target.token, replacement);
    if (!result) {
      alert('La sélection ne correspond plus exactement au texte. Aucune modification n’a été appliquée.');
      state.wordCorrectionTarget = null;
      render();
      return;
    }
    field.value = result.text;
    state.wordCorrectionTarget = null;
    await saveHandler();
  } catch (error) {
    alert('Correction non enregistrée : ' + (error.message || error));
  }
}
function applyReaderWordCorrection() {
  return applyWordCorrection('readerCorrection', 'corpus', saveReaderCorrection);
}
function applyImportedPdfWordCorrection() {
  return applyWordCorrection('pdfPageCorrection', 'pdf', saveImportedPdfCorrection);
}

async function restoreReaderOCR(){const key=state.book+'-'+state.p;const previous=state.pageCorrections[key];delete state.pageCorrections[key];try{const mod=await import('./pdf-reader.js');const cleared=await mod.clearCorpusCorrection(state.book,state.p);if(cleared)state.pageOCR[key]=cleared;else delete state.pageOCR[key];save();render()}catch(e){if(previous!==undefined)state.pageCorrections[key]=previous;save();render();alert('Impossible de supprimer la correction IndexedDB; elle a été restaurée localement : '+e.message)}}
async function restoreReaderCorrectionVersion(index){const key=state.book+'-'+state.p;try{const mod=await import('./pdf-reader.js');const record=await mod.restoreCorpusCorrectionVersion(state.book,state.p,index);if(!record)throw new Error('Aucune version antérieure disponible.');state.pageOCR[key]=record;state.pageCorrections[key]=record.correction;save();render()}catch(e){alert('Restauration de la correction impossible : '+(e.message||e))}}
function exportReaderText(){downloadBlob(state.book+'-'+state.p+'-texte.txt',getPageText(state.book,state.p),'text/plain;charset=utf-8')}
function uncertainTextMarkup(text,words=[]){const segments=state.highlightUncertainTokens?state.highlightUncertainTokens(String(text||''),words):[{text:String(text||''),uncertain:false}];return segments.map(s=>s.uncertain?'<mark class="ocr-uncertain" title="Confiance OCR '+s.confidence+'% · vérification manuelle requise">'+esc(s.text)+'</mark>':esc(s.text)).join('')}
function selectedOcrTextMarkup(text,words=[],selectedWord='',selectedOccurrence=0){
 const source=String(text||'');
 const segments=state.highlightUncertainTokens?state.highlightUncertainTokens(source,words):[{text:source,uncertain:false}];
 const range=selectedWord&&typeof state.findExactOCRTokenRange==='function'?state.findExactOCRTokenRange(source,selectedWord,selectedOccurrence):null;
 let offset=0;
 let selectedIdUsed=false;
 return segments.map(segment=>{
  const value=String(segment.text||'');
  const start=offset;
  const end=start+value.length;
  offset=end;
  const renderPart=part=>segment.uncertain?'<mark class="ocr-uncertain" title="Confiance OCR '+segment.confidence+'% · vérification manuelle requise">'+esc(part)+'</mark>':esc(part);
  if(!range||range.end<=start||range.start>=end)return renderPart(value);
  const localStart=Math.max(0,range.start-start);
  const localEnd=Math.min(value.length,range.end-start);
  const selectedText=value.slice(localStart,localEnd);
  const id=selectedIdUsed?'':' id="pdfSelectedOcrMatch"';
  selectedIdUsed=true;
  const selectedClass='ocr-selected-word'+(segment.uncertain?' ocr-uncertain':'');
  const title=segment.uncertain?'Mot sélectionné depuis le scan · confiance OCR '+segment.confidence+'%':'Mot sélectionné depuis la zone du scan';
  return renderPart(value.slice(0,localStart))+'<mark'+id+' class="'+selectedClass+'" title="'+esc(title)+'">'+esc(selectedText)+'</mark>'+renderPart(value.slice(localEnd));
 }).join('');
}
function renderCorrectionHistory(history, restoreHandler) {
 const entries=Array.isArray(history)?history:[];
 const allowed=new Set(['restoreReaderCorrectionVersion','restoreImportedPdfCorrectionVersion']);
 if(!entries.length||!allowed.has(restoreHandler))return '';
 const items=entries.map((entry,index)=>({entry,index})).reverse().map(({entry,index})=>{
  const date=new Date(entry.updatedAt);
  const dateLabel=Number.isFinite(date.getTime())?date.toLocaleString('fr-FR'):'Date inconnue';
  const actionLabel=entry.action==='cleared'?'Correction retirée':entry.action==='restored'?'Version remplacée':'Version précédente';
  const preview=String(entry.text??'');
  return '<li><div class="correction-history-entry"><p><strong>'+actionLabel+'</strong> · '+esc(dateLabel)+'</p><pre dir="auto">'+esc(preview)+'</pre><button class="btn" type="button" onclick="'+restoreHandler+'('+index+')">Restaurer cette version</button></div></li>';
 }).join('');
 return '<details class="correction-history"><summary>Historique des corrections ('+entries.length+')</summary><p class="muted">Versions précédentes enregistrées localement. La restauration ne modifie pas le texte OCR brut.</p><ol>'+items+'</ol></details>';
}
function assessLibraryOCR(text){const s=String(text||'');const arabic=(s.match(/[\u0600-\u06FF]/g)||[]).length;const latin=(s.match(/[\p{Script=Latin}]/gu)||[]).length;const digits=(s.match(/[0-9٠-٩]/g)||[]).length;const letters=arabic+latin;const visible=[...s].filter(c=>!/\s/u.test(c)).length;const ratio=s.length?arabic/s.length:0;const letterRatio=visible?letters/visible:0;return {weak:s.trim().length<20||(visible>=20&&letterRatio<.3)||(digits>=5&&digits>letters*.35),arabic,latin,digits,ratio,letterRatio}}
async function importPdfFile(file){if(!file)return;state.page='pdfImport';state.pdfImportProgress={status:'Initialisation…',percent:0};render();try{const mod=await import('./pdf-reader.js');const doc=await mod.importPdfDocument(file,(p)=>{const label=el('#pdfImportStatus'),bar=el('#pdfImportBar');if(label)label.textContent=p.message;if(bar)bar.value=p.percent});state.pdfDocMeta=doc;state.importedPdfId=doc.id;state.importedPdfPage=1;state.pdfSelectedOcrWord='';state.pdfSelectedOcrOccurrence=0;state.pdfSelectedOcrGeometryIndex=null;state.importedPdfMode='text';state.pdfImportProgress=null;state.pdfLibraryDocs=await mod.listDocuments();state.page='pdfReader';render()}catch(e){state.pdfImportProgress={status:e.message||'Import PDF échoué',percent:0,error:true,unsupported:e.code==='page-limit'||e.code==='invalid-page-count'||e.code==='invalid-pdf-header',documentId:e.documentId||null};try{const mod=await import('./pdf-reader.js');state.pdfLibraryDocs=await mod.listDocuments()}catch{}render()}}
async function resumeImportedPdfExtraction(id){if(!id||state.pdfImportBusy)return;state.pdfImportBusy=true;state.page='pdfImport';state.pdfImportProgress={status:'Reprise de l’extraction page par page…',percent:0,documentId:id};render();try{const mod=await import('./pdf-reader.js');const doc=await mod.resumePdfTextExtraction(id,(p)=>{state.pdfImportProgress={status:p.message,percent:p.percent,documentId:id};const label=el('#pdfImportStatus'),bar=el('#pdfImportBar');if(label)label.textContent=p.message;if(bar)bar.value=p.percent});state.pdfImportBusy=false;state.pdfLibraryDocs=await mod.listDocuments();state.pdfDocMeta=doc;state.importedPdfId=id;state.importedPdfPage=1;state.pdfSelectedOcrWord='';state.pdfSelectedOcrOccurrence=0;state.importedPdfMode='text';state.pdfImportProgress=null;state.page='pdfReader';render()}catch(e){state.pdfImportBusy=false;state.pdfImportProgress={status:e.message||'Reprise échouée',percent:0,error:true,unsupported:e.code==='page-limit'||e.code==='invalid-page-count',documentId:e.documentId||id};try{const mod=await import('./pdf-reader.js');state.pdfLibraryDocs=await mod.listDocuments()}catch{}render()}}
async function deleteImportedPdf(id){if(!id||!confirm('Supprimer ce PDF importé et son texte local ? Cette action ne supprime pas les transcriptions du corpus.'))return;try{const mod=await import('./pdf-reader.js');const deleted=await mod.deletePdfDocument(id);state.pdfLibraryDocs=await mod.listDocuments();if(state.importedPdfId===id){state.pdfDocMeta=null;state.importedPdfId=null;state.page='books'}render();alert(deleted?'PDF importé supprimé; espace local libéré.':'PDF déjà absent.')}catch(e){alert('Suppression impossible : '+(e.message||e))}}
async function openImportedPdf(id){try{const mod=await import('./pdf-reader.js');const doc=await mod.getDocument(id);if(!doc)throw new Error('Document introuvable dans le stockage local.');if(doc.importStatus==='unsupported')throw new Error(doc.importError||'PDF non pris en charge sur cet appareil.');if(!Number.isInteger(doc.pageCount)||doc.pageCount<1||!Array.isArray(doc.pages)||!doc.pages.length)throw new Error('Le PDF est sauvegardé, mais ses pages ne sont pas encore analysées. Reprenez l’import depuis la bibliothèque.');delete doc.fileBytes;delete doc._pdfBytesStored;state.pdfDocMeta=doc;state.importedPdfId=id;state.importedPdfPage=1;state.pdfSelectedOcrWord='';state.pdfSelectedOcrOccurrence=0;state.wordCorrectionTarget=null;state.importedPdfMode='text';state.page='pdfReader';render()}catch(e){alert(e.message||'Impossible d’ouvrir le PDF')}}
function pdfImport(){const p=state.pdfImportProgress||{status:'Préparation…',percent:0};return shell('<main class="section"><div class="section-head"><div><h1>Import du PDF</h1><p>Extraction page par page, sans modifier le fichier source.</p></div></div><article class="card"><p class="muted">Pour préserver la stabilité sur Android : limite d’import 32 Mio par PDF; le contrôle du stockage réserve une marge de 8 Mio si le navigateur fournit une estimation.</p><p id="pdfImportStatus" role="status" aria-live="polite" aria-atomic="true">'+esc(p.status)+'</p><progress id="pdfImportBar" aria-label="Progression de l’import et extraction des pages PDF" max="100" value="'+(p.percent||0)+'" style="width:100%"></progress>'+(p.error?'<div class="warning"><strong>Import refusé ou interrompu</strong><p>'+esc(p.status)+'</p><small>Si le fichier est trop lourd, compressez-le ou découpez-le. Si le stockage est plein, exportez ou supprimez un PDF importé. Les documents déjà sauvegardés restent conservés.</small></div>':'')+(p.documentId&&!p.unsupported?'<div class="actions"><button class="btn gold" onclick="resumeImportedPdfExtraction(\''+esc(p.documentId)+'\')">Reprendre l’extraction sauvegardée</button></div>':'')+'<div class="actions"><button class="btn" onclick="nav(\'books\')">Retour au corpus</button></div></article></main>')}
function pdfReader(){const d=state.pdfDocMeta;if(!d)return shell('<main class="section"><article class="card">PDF non chargé. <button class="btn" onclick="nav(\'books\')">Corpus</button></article></main>');const p=d.pages[state.importedPdfPage-1]||{text:'',status:'empty'};const mode=state.importedPdfMode;const pageDir=p.direction==='rtl'||p.direction==='ltr'?p.direction:'auto';const displayText=p.correction!=null?p.correction:p.text;const status=p.ocrError?'OCR échoué · réessayer':p.status==='error'?'Extraction échouée · page à réessayer':p.source==='ocr'?(p.confidence==null?'OCR · confiance indisponible · à vérifier':'OCR · confiance '+p.confidence+'% · à vérifier'):p.status==='text'?'Texte extrait du PDF':'Page scannée / sans texte';const pdfUncertainPanel=p.source==='ocr'&&p.uncertainWords?.length?'<div class=\"warning\"><strong>Mots à vérifier (confiance OCR faible)</strong><div class=\"actions\">'+p.uncertainWords.map(w=>'<span class=\"chip\">'+esc(w.text)+' · '+w.confidence+'%</span>').join('')+'</div><small>Vérifiez ces mots dans le PDF original. Le texte n’est pas corrigé automatiquement.</small></div>':'';const selectedWordPanel=state.pdfSelectedOcrWord?'<p class="muted" role="status">Mot sélectionné sur le scan : <b dir="auto">'+esc(state.pdfSelectedOcrWord)+'</b> · occurrence OCR '+(state.pdfSelectedOcrOccurrence+1)+'. <span id="pdfSelectedOcrStatus">Recherche de cette occurrence littérale dans le texte affiché…</span> Une correction manuelle reste indépendante.</p>':'';const correctionHistoryPanel=renderCorrectionHistory(p.correctionHistory,'restoreImportedPdfCorrectionVersion');let results=state.pdfSearchResults.map(r=>'<button class="search-hit" aria-label="Ouvrir page '+r.page+' · '+esc(r.provenance?.label||'Provenance inconnue')+'" onclick="pdfPageNavTo('+r.page+')"><strong>p.'+r.page+' · '+esc(r.provenance?.label||'Provenance inconnue')+'</strong><span dir="'+(r.direction==='rtl'?'rtl':r.direction==='ltr'?'ltr':'auto')+'">'+esc(r.preview)+'</span></button>').join('');let main=mode==='image'?'<article class="card pdf-canvas-wrap"><div class="pdf-canvas-stage"><canvas id="pdfPageCanvas" aria-label="Page PDF originale"></canvas><div id="pdfWordOverlay" class="pdf-word-overlay" aria-label="Zones OCR incertaines sur la page originale"></div></div><p id="pdfWordOverlayStatus" class="muted" role="status" aria-live="polite" aria-atomic="true">Les zones incertaines apparaîtront après une reconnaissance OCR.</p></article>':'<article class="card reader-text"><div class="split"><span class="badge">'+esc(status)+'</span>'+(p.source==='ocr'?'<p class="warning">Texte OCR automatique : vérifiez chaque passage avec le PDF original avant utilisation. La confiance est indicative.'+(p.confidence==null?'<strong> Score de confiance indisponible : vérification manuelle requise.</strong>':'')+(p.quality?.flags?.length?'<small>Indicateurs : '+esc(p.quality.flags.join(' · '))+'</small>':'')+'</p>':p.status==='scanned'?'<p class="warning">Page scannée ou couche texte suspecte : OCR proposé; le texte extrait reste conservé.'+(p.quality?.flags?.length?'<small>Indices : '+esc(p.quality.flags.join(' · '))+'</small>':'')+'</p>':p.status==='error'?'<p class="warning">L’extraction de cette page a échoué. L’import du document a continué. Vous pouvez tenter l’OCR de cette page. '+esc(p.error||'')+'</p>':p.ocrError?'<p class="warning">La dernière tentative OCR a échoué. Le texte existant n’a pas été remplacé. Réessayez lorsque le moteur ou la connexion sera disponible. '+esc(p.ocrError)+'</p>':'')+'<div class="actions"><button class="btn" type="button" aria-label="Réduire la taille du texte" title="Réduire la taille du texte" onclick="changeReaderFont(-2)">A−</button><button class="btn" type="button" aria-label="Augmenter la taille du texte" title="Augmenter la taille du texte" onclick="changeReaderFont(2)">A+</button></div></div>'+pdfUncertainPanel+selectedWordPanel+(p.correctionNeedsReview?'<div class="warning"><strong>Correction manuelle conservée, à vérifier.</strong> Le nouveau texte OCR diffère de la base de cette correction. Comparez avec le PDF original; aucune fusion automatique n’a été faite.</div>':'')+correctionHistoryPanel+'<div class="pdf-text-display" role="document" aria-label="Transcription de la page '+state.importedPdfPage+'" dir="'+pageDir+'" style="font-size:'+state.readerFontSize+'px">'+selectedOcrTextMarkup(displayText||'Aucun texte extractible. Lancez l’OCR de cette page scannée.',p.correction!=null?[]:p.uncertainWords,p.correction!=null?'':state.pdfSelectedOcrWord,state.pdfSelectedOcrOccurrence)+'</div><div class="actions"><button class="btn" type="button" aria-describedby="pdfTextLocateStatus" onclick="locateSelectedOcrTextOnScan()" '+(p.correction!=null||p.source!=='ocr'||!p.wordGeometry?.length?'disabled':'')+'>Localiser la sélection sur le scan</button></div><p id="pdfTextLocateStatus" class="muted" role="status" aria-live="polite">'+(p.correction!=null?'Les positions OCR correspondent au texte brut avant correction; elles ne sont pas appliquées à cette correction.':p.source!=='ocr'||!p.wordGeometry?.length?'Aucune géométrie OCR disponible pour cette page.':'Sélectionnez exactement un mot dans le texte OCR pour retrouver sa zone sur le scan original.')+'</p><label class="field">Correction / transcription manuelle<textarea id="pdfPageCorrection" class="input" rows="8" aria-label="Correction manuelle de la page courante" dir="'+pageDir+'">'+esc(displayText||'')+'</textarea></label><div class="actions"><button class="btn gold" onclick="saveImportedPdfCorrection()">Enregistrer correction</button><button class=btn type=button onclick=prepareImportedPdfWordCorrection()>Sélectionner un mot à corriger</button><button class="btn" onclick="restoreImportedPdfSource()">Restaurer source</button><button class="btn" onclick="copyText(el(\'#pdfPageCorrection\').value)">Copier</button></div>'+renderWordCorrectionPanel('pdf','pdfPageCorrection','applyImportedPdfWordCorrection')+'</article>';
return shell('<div class="readerbar"><button class="btn" onclick="nav(\'books\')">← Corpus</button><strong>'+esc(d.name)+'</strong><span class="pager" aria-live="polite" aria-atomic="true" aria-label="Page courante '+state.importedPdfPage+' sur '+d.pageCount+'"><button class="iconbtn" type="button" aria-label="Page précédente" title="Page précédente" onclick="pdfPageNav(-1)" '+(state.importedPdfPage<=1?'disabled':'')+'>‹</button> p. '+state.importedPdfPage+'/'+d.pageCount+' <button class="iconbtn" type="button" aria-label="Page suivante" title="Page suivante" onclick="pdfPageNav(1)" '+(state.importedPdfPage>=d.pageCount?'disabled':'')+'>›</button></span></div><main class="reader"><article class="card"><div class="split"><div><span class="eyebrow">LECTEUR PDF LOCAL</span><h2>'+esc(d.name)+'</h2><p class="muted">'+d.pageCount+' pages · fichier stocké sur cet appareil · '+esc(d.importStatus==='complete'?'Extraction complète':d.importStatus==='complete-with-errors'?'Extraction terminée avec erreurs':'Extraction à reprendre')+'</p></div><div class="actions"><button class="btn" onclick="setImportedPdfMode(\'text\')">Texte</button><button class="btn" onclick="setImportedPdfMode(\'image\')">PDF original</button></div></div>'+(d.importStatus&&d.importStatus!=='complete'?'<div class="actions"><button class="btn gold" onclick="resumeImportedPdfExtraction(\''+d.id+'\')">Reprendre extraction texte</button></div>':'')+'<div class="actions"><button class="btn" onclick="runPdfOCR()" '+(state.pdfOcrBusy||p.status==='text'?'disabled':'')+'>OCR cette page</button><button class="btn" onclick="runAllPdfOCR()" '+(state.pdfOcrBusy?'disabled':'')+'>OCR pages à traiter</button><button class="btn" onclick="exportImportedPdfText()">Exporter TXT</button><button class="btn" onclick="prepareOCROffline()" '+(state.ocrPrepareBusy?'disabled':'')+'>Préparer OCR hors connexion</button></div><p id="ocrPrepareProgress" class="muted" role="status" aria-live="polite" aria-atomic="true">'+esc(state.ocrPrepareProgress?.status||'Télécharge et met en cache le moteur OCR et les modèles arabe/français.')+'</p><progress id="ocrPrepareBar" aria-label="Préparation du moteur OCR et des modèles hors connexion" max="100" value="'+(state.ocrPrepareProgress?.percent||0)+'" style="width:100%;'+(state.ocrPrepareBusy||state.ocrPrepareProgress?.percent?'':'display:none')+'"></progress><p id="pdfOcrProgress" class="muted" role="status" aria-live="polite" aria-atomic="true">'+(state.pdfOcrBusy?'OCR en cours…':'OCR est local; première utilisation télécharge moteur et modèles.')+'</p><progress id="pdfOcrBar" aria-label="Progression OCR de la page ou du lot PDF" max="100" value="0" style="width:100%;'+(state.pdfOcrBusy?'':'display:none')+'"></progress></article>'+main+'<article class="card"><div class="searchbar"><input id="pdfSearch" class="input" type="search" inputmode="search" aria-label="Rechercher dans le texte du PDF" placeholder="Rechercher dans ce PDF"><button class="btn" onclick="searchImportedPdf()">Rechercher</button></div>'+results+'</article></main>')}
function setImportedPdfMode(mode){state.wordCorrectionTarget=null;state.importedPdfMode=mode;render()}
function pdfPageNav(delta){state.wordCorrectionTarget=null;state.importedPdfPage=Math.max(1,Math.min(state.pdfDocMeta.pageCount,state.importedPdfPage+delta));state.pdfSearchResults=[];state.pdfSelectedOcrWord='';state.pdfSelectedOcrOccurrence=0;state.pdfSelectedOcrGeometryIndex=null;render()}
function pdfPageNavTo(page){state.wordCorrectionTarget=null;state.importedPdfPage=page;state.importedPdfMode='text';state.pdfSelectedOcrWord='';state.pdfSelectedOcrOccurrence=0;state.pdfSelectedOcrGeometryIndex=null;render()}
function renderPdfWordOverlay(pageNo) {
  const overlay = el('#pdfWordOverlay');
  const status = el('#pdfWordOverlayStatus');
  if (!overlay) return;
  overlay.replaceChildren();
  const page = state.pdfDocMeta?.pages?.[pageNo - 1];
  const words = Array.isArray(page?.wordGeometry) ? page.wordGeometry : [];
  const occurrenceByToken = new Map();
  const selectedIndex = state.pdfSelectedOcrGeometryIndex;
  const isUncertain = word => word.confidence == null || word.confidence < 55;
  let uncertainCount = 0;
  for (let wordIndex = 0; wordIndex < words.length; wordIndex += 1) {
    const word = words[wordIndex];
    const token = typeof word?.text === 'string' ? word.text.trim() : '';
    const occurrenceIndex = occurrenceByToken.get(token) || 0;
    if (token) occurrenceByToken.set(token, occurrenceIndex + 1);
    const selected = wordIndex === selectedIndex;
    if (!word?.bbox || (!isUncertain(word) && !selected)) continue;
    if (isUncertain(word)) uncertainCount += 1;
    const box = word.bbox;
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'pdf-word-uncertain' + (selected ? ' is-selected' : '');
    marker.dataset.ocrWordIndex = String(wordIndex);
    marker.setAttribute('aria-pressed', selected ? 'true' : 'false');
    marker.style.left = (box.x * 100) + '%';
    marker.style.top = (box.y * 100) + '%';
    marker.style.width = (box.width * 100) + '%';
    marker.style.height = (box.height * 100) + '%';
    const confidence = word.confidence == null ? 'confiance inconnue' : word.confidence + '%';
    marker.title = word.text + ' · ' + confidence + (selected ? ' · mot localisé depuis le texte' : '');
    marker.setAttribute('aria-label', (selected ? 'Mot sélectionné dans le texte : ' : 'Ouvrir le texte pour le mot OCR à vérifier : ') + word.text + ', occurrence ' + (occurrenceIndex + 1) + ', ' + confidence);
    marker.addEventListener('click', () => openOcrWordInText(word.text, occurrenceIndex, wordIndex));
    overlay.appendChild(marker);
  }
  const selectedMarker = Number.isInteger(selectedIndex)
    ? overlay.querySelector('[data-ocr-word-index="' + selectedIndex + '"]')
    : null;
  if (selectedMarker) selectedMarker.focus();
  if (status) {
    status.textContent = selectedMarker
      ? 'Mot « ' + words[selectedIndex].text + ' » localisé sur le scan original. Touchez une autre zone pour ouvrir son occurrence dans le texte.'
      : uncertainCount
        ? uncertainCount + ' zone(s) OCR incertaine(s) encadrée(s). Touchez une zone pour ouvrir l’occurrence correspondante dans le texte.'
        : words.length
          ? 'Aucune zone sous le seuil de 55 %; la confiance OCR reste indicative.'
          : 'Aucune géométrie OCR enregistrée pour cette page. Lancez l’OCR pour repérer les mots incertains.';
  }
}

/** Open the exact OCR occurrence from a word box without changing source text. */
function openOcrWordInText(wordText, occurrenceIndex = 0, geometryIndex = null) {
  const token = typeof wordText === 'string' ? wordText.trim() : '';
  if (!token || !state.pdfDocMeta || !Number.isInteger(state.importedPdfPage)) return;
  state.pdfSelectedOcrWord = token;
  state.pdfSelectedOcrOccurrence = Number.isInteger(occurrenceIndex) && occurrenceIndex >= 0 ? occurrenceIndex : 0;
  state.pdfSelectedOcrGeometryIndex = Number.isInteger(geometryIndex) && geometryIndex >= 0 ? geometryIndex : null;
  state.importedPdfMode = 'text';
  const documentId = state.pdfDocMeta.id;
  const pageNo = state.importedPdfPage;
  render();
  const search = el('#pdfSearch');
  if (search) {
    search.value = token;
    searchImportedPdf();
  }
  scrollToSelectedOcrMatch(token, state.pdfSelectedOcrOccurrence, documentId, pageNo);
}

/** Scroll to the exact OCR occurrence after the text view has been rendered. */
function scrollToSelectedOcrMatch(token, occurrenceIndex, documentId, pageNo) {
  const reveal = () => {
    if (state.page !== 'pdfReader' || state.pdfDocMeta?.id !== documentId ||
        state.importedPdfPage !== pageNo || state.pdfSelectedOcrWord !== token ||
        state.pdfSelectedOcrOccurrence !== occurrenceIndex) return;
    const status = el('#pdfSelectedOcrStatus');
    const match = el('#pdfSelectedOcrMatch');
    if (match) {
      if (status) status.textContent = 'Occurrence OCR '+(occurrenceIndex+1)+' : correspondance littérale repérée. Le texte source reste inchangé.';
      if (typeof match.scrollIntoView === 'function') match.scrollIntoView({block:'center',behavior:'smooth'});
    } else if (status) {
      status.textContent = 'Occurrence OCR '+(occurrenceIndex+1)+' : Aucune correspondance littérale dans le texte affiché. Vérifiez le scan; aucune correction automatique n’a été appliquée.';
    }
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(reveal);
  else reveal();
}

/** Locate an exact user-selected OCR word on the original PDF page. */
function locateSelectedOcrTextOnScan() {
  const pageNo = state.importedPdfPage;
  const page = state.pdfDocMeta?.pages?.[pageNo - 1];
  const status = el('#pdfTextLocateStatus');
  const report = message => { if (status) status.textContent = message; };
  if (!state.pdfDocMeta?.id || !page || !Number.isInteger(pageNo)) {
    report('Aucune page PDF active.');
    return;
  }
  if (page.correction != null || page.source !== 'ocr') {
    report('Les coordonnées correspondent au texte OCR brut. Elles ne sont pas appliquées à une correction manuelle ou à une autre source.');
    return;
  }
  if (!Array.isArray(page.wordGeometry) || !page.wordGeometry.length ||
      typeof state.mapOcrGeometryToTextRanges !== 'function') {
    report('Aucune géométrie OCR exploitable pour cette page.');
    return;
  }
  const root = el('.pdf-text-display');
  const selection = window.getSelection();
  if (!root || !selection || selection.rangeCount === 0) {
    report('Sélectionnez un seul mot dans la transcription OCR.');
    return;
  }
  const selectedRange = selection.getRangeAt(0);
  if (!root.contains(selectedRange.startContainer) || !root.contains(selectedRange.endContainer)) {
    report('La sélection doit se trouver dans le texte OCR de cette page.');
    return;
  }
  const selectedText = selection.toString();
  const token = selectedText.trim();
  if (!token || /\s/u.test(token)) {
    report('Sélectionnez exactement un mot OCR, sans espace ni phrase entière.');
    return;
  }
  const prefix = document.createRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(selectedRange.startContainer, selectedRange.startOffset);
  const prefixLength = prefix.toString().length;
  const leading = selectedText.length - selectedText.trimStart().length;
  const trailing = selectedText.length - selectedText.trimEnd().length;
  const start = prefixLength + leading;
  const end = prefixLength + selectedText.length - trailing;
  const match = state.mapOcrGeometryToTextRanges(String(page.text || ''), page.wordGeometry)
    .find(item => item.start === start && item.end === end && item.token === token);
  if (!match) {
    report('Aucune boîte OCR ne correspond exactement à cette sélection. Le scan et le texte restent inchangés.');
    return;
  }
  state.pdfSelectedOcrWord = match.token;
  state.pdfSelectedOcrOccurrence = match.occurrenceIndex;
  state.pdfSelectedOcrGeometryIndex = match.wordIndex;
  state.importedPdfMode = 'image';
  render();
}

async function renderImportedPdfCanvas() {
  const generation = ++state.pdfRenderGeneration;
  const docId = state.pdfDocMeta?.id;
  const pageNo = state.importedPdfPage;
  if (!docId || state.importedPdfMode !== 'image') return;
  const canvas = el('#pdfPageCanvas');
  if (!canvas) return;
  const request = { generation, documentId: docId, pageNo, mode: 'image' };
  let mod = null;
  const isCurrent = () => {
    const canvasConnected = canvas.isConnected && el('#pdfPageCanvas') === canvas;
    if (generation !== state.pdfRenderGeneration || state.page !== 'pdfReader' ||
        state.pdfDocMeta?.id !== docId || state.importedPdfPage !== pageNo ||
        state.importedPdfMode !== 'image' || !canvasConnected) return false;
    return !mod || mod.isCurrentPdfRenderRequest(request, {
      generation: state.pdfRenderGeneration,
      documentId: state.pdfDocMeta?.id,
      pageNo: state.importedPdfPage,
      mode: state.importedPdfMode,
      view: state.page,
      canvasConnected
    });
  };
  try {
    mod = await import('./pdf-reader.js');
    if (!isCurrent()) return;
    await mod.renderPage(canvas, docId, pageNo, 1.35, isCurrent);
    if (!isCurrent()) return;
    renderPdfWordOverlay(pageNo);
  } catch (error) {
    if (!isCurrent()) return;
    const overlay = el('#pdfWordOverlay');
    if (overlay) overlay.replaceChildren();
    const overlayStatus = el('#pdfWordOverlayStatus');
    if (overlayStatus) overlayStatus.textContent = 'Le rendu original est indisponible; aucune superposition OCR n’est affichée.';
    const ctx = canvas.getContext('2d');
    canvas.width = 600;
    canvas.height = 150;
    ctx.fillText('Rendu PDF impossible: ' + error.message, 20, 40);
  }
}
async function runPdfOCR() {
  if (state.pdfOcrBusy) return;
  const docId = state.pdfDocMeta?.id;
  const pageNo = state.importedPdfPage;
  if (!docId || !Number.isInteger(pageNo)) return;
  const targetVisible = () => state.page === 'pdfReader' && state.pdfDocMeta?.id === docId && state.importedPdfPage === pageNo;
  const updateProgress = value => {
    if (!targetVisible()) return;
    const label = el('#pdfOcrProgress');
    const bar = el('#pdfOcrBar');
    if (label) label.textContent = value.status;
    if (bar) {
      bar.style.display = 'block';
      bar.value = Math.round((value.progress || 0) * 100);
    }
  };
  state.pdfOcrBusy = true;
  render();
  try {
    const mod = await import('./pdf-reader.js');
    const page = await mod.ocrPage(docId, pageNo, updateProgress);
    if (state.pdfDocMeta?.id === docId && Array.isArray(state.pdfDocMeta.pages)) {
      state.pdfDocMeta.pages[pageNo - 1] = page;
    }
    state.pdfOcrBusy = false;
    render();
  } catch (error) {
    state.pdfOcrBusy = false;
    try {
      const mod = await import('./pdf-reader.js');
      const updated = await mod.savePageOCRFailure(docId, pageNo, error);
      if (state.pdfDocMeta?.id === docId) state.pdfDocMeta = updated;
    } catch {}
    render();
    if (targetVisible()) alert('OCR impossible: ' + (error.message || error));
  }
}
async function runAllPdfOCR() {
  if (state.pdfOcrBusy) return;
  const docId = state.pdfDocMeta?.id;
  if (!docId) return;
  const pageCount = Number.isInteger(state.pdfDocMeta.pageCount)
    ? state.pdfDocMeta.pageCount
    : (state.pdfDocMeta.pages || []).length;
  // Snapshot page metadata for batch planning; writes still merge against IndexedDB's latest state.
  const initialPages = Array.isArray(state.pdfDocMeta.pages)
    ? state.pdfDocMeta.pages.map(page => ({ ...page }))
    : [];
  const documentVisible = () => state.page === 'pdfReader' && state.pdfDocMeta?.id === docId;
  state.pdfOcrBusy = true;
  render();
  const failures = [];
  const emptyResults = [];
  try {
    const mod = await import('./pdf-reader.js');
    const todo = mod.getPdfOCRBatchTargets(initialPages);
    if (!todo.length) {
      state.pdfOcrBusy = false;
      render();
      if (documentVisible()) {
        alert('Aucune page ne nécessite un nouvel OCR automatique. Les pages déjà reconnues sans texte ne sont pas relancées en boucle; utilisez « OCR cette page » pour une nouvelle tentative ciblée.');
      }
      return;
    }
    for (let index = 0; index < todo.length; index++) {
      const pageNo = todo[index];
      try {
        const page = await mod.ocrPage(docId, pageNo, value => {
          if (!documentVisible()) return;
          const label = el('#pdfOcrProgress');
          const bar = el('#pdfOcrBar');
          if (label) label.textContent = 'OCR page ' + pageNo + '/' + pageCount + ' · ' + value.status;
          if (bar) {
            bar.style.display = 'block';
            bar.value = Math.round(((index + (value.progress || 0)) / Math.max(todo.length, 1)) * 100);
          }
        });
        if (state.pdfDocMeta?.id === docId && Array.isArray(state.pdfDocMeta.pages)) {
          state.pdfDocMeta.pages[pageNo - 1] = page;
        }
        if (!String(page?.text || '').trim()) emptyResults.push(pageNo);
      } catch (error) {
        try {
          const updated = await mod.savePageOCRFailure(docId, pageNo, error);
          if (state.pdfDocMeta?.id === docId) state.pdfDocMeta = updated;
        } catch (persistError) {
          failures.push({
            page: pageNo,
            message: (error.message || String(error)) + ' · sauvegarde de l’erreur impossible : ' + (persistError.message || String(persistError))
          });
          continue;
        }
        failures.push({ page: pageNo, message: error.message || String(error) });
      }
    }
    state.pdfOcrBusy = false;
    render();
    if (!documentVisible()) return;
    const notices = [];
    if (failures.length) {
      notices.push('OCR terminé avec ' + failures.length + ' échec(s) : ' +
        failures.map(item => 'p.' + item.page + ' (' + item.message + ')').join('; '));
    }
    if (emptyResults.length) {
      notices.push('Aucun texte reconnu sur les pages ' + emptyResults.join(', ') +
        '. Elles restent consultables dans le PDF original et ne seront pas relancées automatiquement. Une nouvelle tentative peut être lancée page par page.');
    }
    if (notices.length) alert(notices.join('\n\n'));
  } catch (error) {
    state.pdfOcrBusy = false;
    render();
    if (documentVisible()) alert('OCR interrompu: ' + (error.message || error));
  }
}
async function saveImportedPdfCorrection() {
  state.wordCorrectionTarget = null;
  const docId = state.pdfDocMeta?.id;
  const pageNo = state.importedPdfPage;
  const text = el('#pdfPageCorrection')?.value ?? '';
  if (!docId || !Number.isInteger(pageNo)) return;
  const mod = await import('./pdf-reader.js');
  const updated = await mod.savePageText(docId, pageNo, text);
  if (state.pdfDocMeta?.id === docId) state.pdfDocMeta = updated;
  state.pdfSelectedOcrWord = '';
  state.pdfSelectedOcrOccurrence = 0;
  state.pdfSelectedOcrGeometryIndex = null;
  state.pdfLibraryDocs = await mod.listDocuments();
  render();
}
async function restoreImportedPdfSource() {
  const docId = state.pdfDocMeta?.id;
  const pageNo = state.importedPdfPage;
  if (!docId || !Number.isInteger(pageNo)) return;
  const mod = await import('./pdf-reader.js');
  const updated = await mod.restorePageSource(docId, pageNo);
  if (state.pdfDocMeta?.id === docId) state.pdfDocMeta = updated;
  state.pdfSelectedOcrWord = '';
  state.pdfSelectedOcrOccurrence = 0;
  state.pdfSelectedOcrGeometryIndex = null;
  state.pdfLibraryDocs = await mod.listDocuments();
  render();
}
async function restoreImportedPdfCorrectionVersion(index) {
  const docId = state.pdfDocMeta?.id;
  const pageNo = state.importedPdfPage;
  if (!docId || !Number.isInteger(pageNo)) return;
  try {
    const mod = await import('./pdf-reader.js');
    const updated = await mod.restorePageCorrectionVersion(docId, pageNo, index);
    if (state.pdfDocMeta?.id === docId) state.pdfDocMeta = updated;
    state.pdfLibraryDocs = await mod.listDocuments();
    render();
  } catch (error) {
    alert('Restauration de la correction impossible : ' + (error.message || error));
  }
}
function searchImportedPdf() {
  const doc = state.pdfDocMeta;
  const query = el('#pdfSearch')?.value || '';
  if (!doc?.id) return;
  if (state.pdfSelectedOcrWord && query !== state.pdfSelectedOcrWord) {
    state.pdfSelectedOcrWord = '';
    state.pdfSelectedOcrOccurrence = 0;
    state.pdfSelectedOcrGeometryIndex = null;
  }
  import('./pdf-reader.js').then(mod => {
    if (state.page !== 'pdfReader' || state.pdfDocMeta?.id !== doc.id) return;
    state.pdfSearchResults = mod.searchDocument(doc, query);
    render();
    if (state.pdfSelectedOcrWord && query === state.pdfSelectedOcrWord) {
      scrollToSelectedOcrMatch(state.pdfSelectedOcrWord, state.pdfSelectedOcrOccurrence, doc.id, state.importedPdfPage);
    }
  }).catch(error => {
    if (state.page === 'pdfReader' && state.pdfDocMeta?.id === doc.id) {
      alert('Recherche PDF impossible : ' + (error.message || error));
    }
  });
}
function exportImportedPdfText(){const d=state.pdfDocMeta;if(!d)return;const txt=d.pages.map((p,i)=>'PAGE '+(i+1)+'\\n\\n'+(p.correction!=null?p.correction:p.text||'')).join('\\n\\n');downloadBlob(d.name.replace(/[^\w-]+/g,'_')+'.txt',txt,'text/plain;charset=utf-8')}

async function openPdfFromUrl(url,name){try{const response=await fetch(url);if(!response.ok)throw new Error('HTTP '+response.status);const blob=await response.blob();const file=new File([blob],name+'.pdf',{type:'application/pdf'});await importPdfFile(file)}catch(e){alert('Impossible de charger le PDF: '+e.message)}}
function openBook(id,p=1,lineIndex=null){if(!books[id])return;state.book=id;state.p=Math.max(1,Math.min(books[id].pages,p));state.readerTargetLine=Number.isInteger(lineIndex)&&lineIndex>=0?lineIndex:null;if(books[id].textOnly)state.readerMode='text';else if(state.readerMode==='image')state.readerMode='scroll';state.readerScrollTarget=state.readerMode==='scroll'?state.p:null;state.page='reader';rememberVisit();render()}
function scrollCorpusToPage(pageNo){const book=books[state.book];if(!book||!Number.isInteger(pageNo))return;const target=Math.max(1,Math.min(book.pages,pageNo));state.p=target;rememberVisit();if(state.readerMode==='scroll'){const page=el('#corpus-page-'+target);if(page)page.scrollIntoView({behavior:'smooth',block:'start'});}else render();const counter=el('#readerPageCounter');if(counter)counter.textContent='p. '+state.p+'/'+book.pages;}
function openBookTextFromScroll(pageNo){if(!books[state.book])return;state.p=Math.max(1,Math.min(books[state.book].pages,pageNo));state.readerMode='text';state.readerScrollTarget=null;rememberVisit();render()}
function openBookPageFromScroll(pageNo){if(!books[state.book])return;state.p=Math.max(1,Math.min(books[state.book].pages,pageNo));state.readerMode='image';state.readerScrollTarget=null;rememberVisit();render()}
function observeCorpusScrollPages(){if(state.readerScrollObserver){state.readerScrollObserver.disconnect();state.readerScrollObserver=null}if(state.page!=='reader'||state.readerMode!=='scroll'||typeof IntersectionObserver==='undefined')return;const pages=document.querySelectorAll('.reader-scroll-item[data-corpus-page]');if(!pages.length)return;const observer=new IntersectionObserver(entries=>{const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(!visible)return;const pageNo=Number(visible.target.dataset.corpusPage);if(!Number.isInteger(pageNo)||pageNo<1||pageNo>books[state.book].pages||pageNo===state.p)return;state.p=pageNo;const counter=el('#readerPageCounter');if(counter)counter.textContent='p. '+pageNo+'/'+books[state.book].pages;rememberVisit()},{root:null,rootMargin:'-30% 0px -45% 0px',threshold:[0,.15,.35,.55,.75]});pages.forEach(page=>observer.observe(page));state.readerScrollObserver=observer}
function rememberVisit(){if(!state.book)return;state.history=[{kind:'page',book:state.book,p:state.p,date:new Date().toISOString()},...state.history.filter(x=>!(x.kind==='page'&&x.book===state.book&&x.p===state.p))].slice(0,100);save()}
function pushCalcHistory(){if(!state.text.trim())return;const r=calc();state.history=[{kind:'calc',text:state.text,total:r.total,date:new Date().toISOString()},...state.history.filter(x=>!(x.kind==='calc'&&x.text===state.text))].slice(0,100);save()}
function getManualPage(book,p){return book==='idrissiya'?MANUAL_IDRISSIYA.find(x=>x.page===p)||null:book==='djaldjaloutiya'?MANUAL_DJALDJALOUTIYA.find(x=>x.page===p)||null:book==='qasidas'?MANUAL_QASIDAS.find(x=>x.page===p)||null:null}
function getPageText(book,p){const key=book+'-'+p;if(Object.prototype.hasOwnProperty.call(state.pageCorrections,key))return state.pageCorrections[key];const manual=getManualPage(book,p);if(manual&&String(manual.text||'').trim())return manual.text;if(state.pageOCR[key]?.text)return state.pageOCR[key].text;return OCR_INDEX.find(x=>x.book===book&&x.page===p)?.text||''}
function getPageMeta(book,p){const manual=getManualPage(book,p);if(manual)return {book,page:p,text:manual.text,source:manual.provenance||'Transcription intégrale fournie par l’utilisateur',extraction:'manual-full-transcription',verificationStatus:'transcription utilisateur · non vérifiée',language:'ara',direction:'rtl',sourceLabel:manual.sourceLabel};return OCR_INDEX.find(x=>x.book===book&&x.page===p)||null}
function selectOCR(){const s=window.getSelection()?.toString().trim();if(s){if(!confirm('Confirmez-vous avoir vérifié visuellement ce passage OCR sur la page source ?'))return;state.text=s;pushCalcHistory();nav('abjad')}else alert('Sélectionnez d’abord un passage dans le texte OCR.')}
function useWholePage(){const t=getPageText(state.book,state.p);if(!t)return alert('Aucun texte OCR disponible.');if(!confirm('L’OCR est une aide et peut contenir des erreurs. Vérifiez visuellement chaque lettre sur la page avant de poursuivre le calcul. Continuer ?'))return;state.text=t;pushCalcHistory();nav('abjad')}
function manualPassage(){state.text='';nav('abjad')}
function shell(content){document.documentElement.dataset.theme=state.theme;return `<div class="app"><header class="hero"><button class="brand" onclick="nav('home')"><span class="ar">مفتاح الحروف</span><strong>Miftah al-Huruf</strong><small>Poids Mystique · Ilm al-Huruf</small></button><div class="hero-actions"><button class="iconbtn" onclick="toggleTheme()">${state.theme==='clair'?'☾':'☀'}</button><button class="iconbtn" onclick="nav('settings')">⚙</button></div></header>${content}<nav class="nav"><button onclick="nav('home')" class="${state.page==='home'?'active':''}">⌂<small>Accueil</small></button><button onclick="nav('books')" class="${['books','reader','search'].includes(state.page)?'active':''}">▤<small>Corpus</small></button><button onclick="nav('abjad')" class="${state.page==='abjad'?'active':''}">∑<small>Calcul</small></button><button onclick="nav('analyse')" class="${state.page==='analyse'?'active':''}">✦<small>Expert</small></button><button onclick="nav('assistant')" class="${['assistant','sources'].includes(state.page)?'active':''}">◌<small>Sources</small></button></nav></div>`}
function home(){return shell(`<main class="section"><div class="hero-card"><div><span class="eyebrow">ÉDITION FINALE · 1.0.0</span><h1>Science des lettres, des nombres et des textes</h1><p>Lecteur local, calcul Abjad Maghrébi, sélection de passages, recherche, rapport Master Expert en six sections et calcul astronomique reproductible.</p></div><button class="btn gold" onclick="nav('abjad')">Nouveau calcul</button></div><div class="grid cards3">${Object.entries(books).map(([id,b])=>{const coverage=getBookOCRCoverage(id,b);return `<article class="card book" onclick="openBook('${id}')"><span class="ar book-ar">${b.ar}</span><span class="eyebrow">${coverage.available?'TEXTE DISPONIBLE':'IMAGE SOURCE'}</span><h2>${b.name}</h2><p>${formatBookOCRCoverage(id,b)}</p><button class="btn primary">Lire le corpus</button></article>`}).join('')}</div><div class="grid cards2"><article class="card"><h3>Calcul Abjad</h3><p>28 lettres, classification élémentale, pivot fixe 2049, détail lettre par lettre et trois contrôles de cohérence.</p><button class="btn" onclick="nav('abjad')">Ouvrir le calculateur</button></article><article class="card"><h3>Master Expert</h3><p>Rapport structuré en six sections. Toute information absente des sources est explicitement marquée comme absente.</p><button class="btn" onclick="nav('analyse')">Produire un rapport</button></article></div><div class="card source-banner"><b>Principe documentaire</b><p>Le moteur distingue le texte source, le calcul mathématique, l’interprétation et les informations non documentées. Il ne fabrique ni verset, ni attribution, ni protocole.</p></div></main>`) }
function booksPage(){const imported=state.pdfLibraryDocs.map(d=>{const unsupported=d.importStatus==='unsupported';const incomplete=d.importStatus&&d.importStatus!=='complete'&&!unsupported;const status=unsupported?'PDF non pris en charge':d.importStatus==='complete'?'Extraction complète':d.importStatus==='complete-with-errors'?'Extraction terminée avec erreurs':d.importStatus==='extracting'?'Extraction interrompue':'Import à reprendre';return `<div class="list-row"><div><strong>${esc(d.name)}</strong><p class="muted">${d.pageCount} pages · ${esc(d.fileName)}</p><p class="muted">${esc(status)}</p></div><div class="actions"><button class="btn" onclick="openImportedPdf('${d.id}')">Ouvrir</button>${incomplete?`<button class="btn gold" onclick="resumeImportedPdfExtraction('${d.id}')">Reprendre</button>`:''}<button class="btn" onclick="deleteImportedPdf('${d.id}')">Supprimer</button></div></div>`}).join('');return shell(`<main class="section"><div class="section-head"><div><h1>Corpus</h1><p>Documents source, chapitres, qasidas et lecture hors connexion.</p></div><button class="btn" onclick="nav('search')">⌕ Rechercher</button></div><article class="card"><h2>Importer un PDF personnel</h2><p class="muted">Extraction du texte page par page. Les pages scannées peuvent ensuite être OCRisées en arabe et français. Le fichier reste sur cet appareil.</p><label class="btn primary">Choisir un PDF<input type="file" accept="application/pdf,.pdf" hidden onchange="importPdfFile(this.files[0])"></label></article>${imported?`<article class="card"><h2>PDF importés sur cet appareil</h2>${imported}</article>`:''}${Object.entries(books).map(([id,b])=>`<article class="card list-row"><div><span class="ar">${b.ar}</span><span class="eyebrow">${esc(b.source)}</span><h2>${esc(b.name)}</h2><p>${formatBookOCRCoverage(id,b)}</p></div><div class="actions"><button class="btn" onclick="openChapterLibrary('${id}')">Chapitres</button><button class="btn primary" onclick="openBook('${id}')">Lire</button></div></article>`).join('')}<article class="card"><h3>Favoris</h3>${state.bookmarks.length?state.bookmarks.map(x=>`<button class="chip" onclick="openBook('${x.book}',${x.p})">${books[x.book]?.name||x.book} · p.${x.p}</button>`).join(''):'<p class="muted">Aucun favori.</p>'}</article></main>`)}
function openChapterLibrary(bookId){if(!books[bookId])return;state.chapterBook=bookId;state.page='chapters';render()}
function createChapter(){const bookId=state.chapterBook;if(!bookId||!books[bookId])return;const title=prompt('Titre du chapitre tel qu’il apparaît dans le livre :');if(!title?.trim())return;const list=Array.isArray(state.chapterCatalog[bookId])?state.chapterCatalog[bookId]:[];list.push({id:'ch-'+Date.now(),title:title.trim(),qasidas:[]});state.chapterCatalog[bookId]=list;save();render()}
function createChapterQasida(chapterId){const bookId=state.chapterBook;const list=state.chapterCatalog[bookId]||[];const chapter=list.find(x=>x.id===chapterId);if(!chapter)return;const title=prompt('Titre exact de la qasida / du texte :');if(!title?.trim())return;const rawPages=prompt('Pages source séparées par des virgules (ex. 12,13,14). Vérifiez les pages sur le scan :');if(!rawPages)return;const pages=[...new Set(rawPages.split(',').map(x=>Number(x.trim())).filter(x=>Number.isInteger(x)&&x>=1&&x<=books[bookId].pages))].sort((x,y)=>x-y);if(!pages.length)return alert('Aucune page valide.');chapter.qasidas.push({id:'qa-'+Date.now(),title:title.trim(),pages,verification:'user-organized'});save();render()}
function openChapterQasida(bookId,qasidaId){const chapterList=state.chapterCatalog[bookId]||[];const item=chapterList.flatMap(ch=>ch.qasidas||[]).find(q=>q.id===qasidaId);if(!item||!item.pages?.length)return;openBook(bookId,item.pages[0])}
function chapters(){
 const bookId=state.chapterBook,b=books[bookId],list=state.chapterCatalog[bookId]||[];
 if(!b)return shell(`<main class="section"><button class="btn" onclick="nav('books')">Retour au corpus</button></main>`);
 const chapterQuery=String(state.chapterQuery||'').trim().toLocaleLowerCase();
 const matchingChapters=list.filter(ch=>!chapterQuery||[ch.title,...(ch.qasidas||[]).flatMap(q=>[q.title,...(q.pages||[])])].join(' ').toLocaleLowerCase().includes(chapterQuery));
 const chapterCards=matchingChapters.map(ch=>`<article class="card"><h2>${esc(ch.title)}</h2><p class="muted">${(ch.qasidas||[]).length} qasida(s) organisée(s)</p><button class="btn" onclick="createChapterQasida('${esc(ch.id)}')">+ Ajouter une qasida / texte</button>${(ch.qasidas||[]) .map(q=>`<div class="list-row"><div><strong>${esc(q.title)}</strong><p class="muted">Pages source : ${q.pages.join(', ')} · classement manuel</p></div><button class="btn primary" onclick="openChapterQasida('${bookId}','${q.id}')">Ouvrir</button></div>`).join('')}</article>`).join('');
 return shell(`<main class="section"><div class="section-head"><div><h1>Chapitres · ${esc(b.name)}</h1><p>Organisation éditoriale locale, à vérifier sur le document original.</p></div><button class="btn" onclick="nav('books')">← Corpus</button></div><article class="card warning"><strong>Intégrité des sources</strong><p>Les limites de chapitres et les titres ne sont pas encore établis automatiquement : l’OCR actuel ne fournit pas une table des matières suffisamment fiable. Ajoutez les titres exacts et les pages après vérification du scan. Rien n’est inventé ni attribué automatiquement.</p></article><div class="searchbar"><input id="chapterSearch" class="input" type="search" value="${esc(state.chapterQuery)}" placeholder="Rechercher un chapitre, une qasida ou une page" onkeydown="if(event.key==='Enter'){state.chapterQuery=this.value;render()}"><button class="btn gold" type="button" onclick="state.chapterQuery=el('#chapterSearch').value;render()">Rechercher</button><button class="btn" type="button" onclick="state.chapterQuery='';render()">Effacer</button></div><div class="actions"><button class="btn gold" onclick="createChapter()">+ Ajouter un chapitre vérifié</button></div>${chapterCards||(chapterQuery?'<article class="card empty">Aucun chapitre, qasida ou numéro de page ne correspond à cette recherche.</article>':'<article class="card empty">Aucun chapitre confirmé pour ce livre. Créez sa structure à partir de la table des matières et des scans originaux.</article>')}</main>`);
}
function reader(){const b=books[state.book]||books.bourda;const key=state.book+'-'+state.p;const txt=getPageText(state.book,state.p);const meta=getPageMeta(state.book,state.p);const localOCR=state.pageOCR[key];const mode=b.textOnly?'text':state.readerMode;const quality=assessLibraryOCR(txt);const uncertainWords=localOCR?.uncertainWords||meta?.uncertainWords||[];const confidence=localOCR?localOCR.confidence:meta?.confidence;const sourceBadge=localOCR?(confidence==null?'OCR local · confiance indisponible':'OCR local · confiance '+confidence+'%'):meta?.extraction==='pdf-text-layer'?'Texte natif PDF · '+(meta.language==='tr-Latn'?'turc/latin':'extraction'):meta?.extraction==='manual-cover-transcription'?'Transcription manuelle de couverture':meta?.extraction==='legacy-indexed-text'?'Transcription historique · provenance inconnue':meta?.source?esc(meta.source):meta?.confidence!=null?'OCR préindexé · '+meta.confidence+'%':txt?'OCR/index disponible':'Aucune transcription';const isOCRSource=!!localOCR||meta?.extraction==='ocr-indexed'||meta?.extraction==='legacy-indexed-text'||(!meta?.extraction&&!!txt);const confidenceUnknownWarning=txt&&meta?.extraction==='legacy-indexed-text'?'<div class="warning">Transcription historique sans provenance technique ni score de confiance : comparez intégralement à l’image originale.</div>':txt&&isOCRSource&&confidence==null?'<div class="warning">Confiance OCR indisponible : comparez la transcription à l’image originale, aucun score de fiabilité n’a été fourni.</div>':'';const textCardLabel=localOCR?'OCR local':meta?.extraction==='pdf-text-layer'?'Texte natif PDF':meta?.extraction==='manual-cover-transcription'?'Transcription manuelle de couverture':meta?.extraction==='legacy-indexed-text'?'Transcription historique non documentée':'Transcription indexée';const textCardNote=localOCR?'OCR approximatif : vérifiez visuellement avant toute utilisation.':meta?.extraction==='pdf-text-layer'?'Texte extrait de la couche PDF; comparez à l’image fidèle.':meta?.extraction==='manual-cover-transcription'?'Transcription visuelle de couverture, non confirmée par l’utilisateur; le logo arabe n’est pas transcrit.':meta?.extraction==='legacy-indexed-text'?'Transcription historique conservée sans modification; moteur, méthode et confiance inconnus. Comparer à l’image avant toute utilisation.':'Transcription OCR préindexée non vérifiée; comparez à l’image originale avant toute utilisation.';const uncertainPanel=uncertainWords.length?'<div class="warning"><strong>Mots à vérifier (confiance OCR faible)</strong><div class="actions">'+uncertainWords.map(w=>'<span class="chip">'+esc(w.text)+' · '+w.confidence+'%</span>').join('')+'</div><small>Comparez chaque mot à l’image originale; la reconnaissance n’est pas une correction.</small></div>':'';const correctionHistoryPanel=renderCorrectionHistory(localOCR?.correctionHistory,'restoreReaderCorrectionVersion');const qualityFlags=meta?.quality?.flags||[];let content='';if(mode==='scroll'){content='<div class="reader-scroll-list" aria-label="Toutes les pages de '+esc(b.name)+'">'+Array.from({length:b.pages},(_,index)=>{const pageNo=index+1;return '<figure id="corpus-page-'+pageNo+'" data-corpus-page="'+pageNo+'" class="reader-scroll-item"><figcaption><strong>Page '+pageNo+' / '+b.pages+'</strong><span class="actions"><button class="btn" type="button" onclick="openBookTextFromScroll('+pageNo+')">Lire le texte</button><button class="btn" type="button" onclick="openBookPageFromScroll('+pageNo+')">Vue page</button></span></figcaption><img class="page-img" src="'+b.dir+'/'+String(pageNo).padStart(3,'0')+'.jpg" alt="'+esc(b.name)+' — page '+pageNo+'" loading="'+(pageNo===1?'eager':'lazy')+'" decoding="async"></figure>'}).join('')+'</div>'}else if(mode==='image'){content='<img class="page-img" src="'+b.dir+'/'+String(state.p).padStart(3,'0')+'.jpg" alt="'+esc(b.name)+' — page '+state.p+'" loading="eager">'}else{content='<article class="card reader-text"><div class="split"><span class="badge">'+sourceBadge+'</span><div class="actions"><button class="btn" type="button" aria-label="Réduire la taille du texte" title="Réduire la taille du texte" onclick="changeReaderFont(-2)">A−</button><button class="btn" type="button" aria-label="Augmenter la taille du texte" title="Augmenter la taille du texte" onclick="changeReaderFont(2)">A+</button></div></div><div class="pdf-text-display artext" dir="auto" style="font-size:'+state.readerFontSize+'px">'+uncertainTextMarkup(txt||'Aucun texte reconnu. Lancez l’OCR de la page image.',uncertainWords)+'</div><p class="warning">'+(meta?.extraction==='manual-full-transcription'?'Transcription fournie par l’utilisateur; elle n’a pas été vérifiée indépendamment.':meta?.extraction==='pdf-text-layer'?'Couche textuelle native extraite du PDF; aucune correction automatique. Comparez à la page source.':meta?.quality?.needsReview||txt&&quality.weak?'Qualité OCR probablement faible. Vérification visuelle indispensable.':'Texte OCR/transcription non certifié. Comparez toujours à la page originale.')+'</p>'+(qualityFlags.length?'<div class="warning">Indicateurs OCR : '+esc(qualityFlags.join(' · '))+'</div>':'')+confidenceUnknownWarning+(localOCR?.ocrError?'<div class="warning">Dernière tentative OCR échouée : '+esc(localOCR.ocrError)+' · relancez OCR de la page.</div>':'')+(localOCR?.correctionNeedsReview?'<div class="warning"><strong>Le nouvel OCR diffère de la base de la correction manuelle.</strong> La correction est conservée séparément; comparez-la à l’image originale avant utilisation.</div>':'')+(localOCR?.correctionUpdatedAt?'<div class="warning">Correction manuelle enregistrée le '+esc(localOCR.correctionUpdatedAt)+' · comparez-la à la source originale.</div>':'')+uncertainPanel+correctionHistoryPanel+'<label class="field">Correction / transcription<textarea id="readerCorrection" class="input" rows="8" dir="auto">'+esc(txt)+'</textarea></label><div class="actions"><button class="btn gold" onclick="saveReaderCorrection()">Enregistrer localement</button><button class=btn type=button onclick=prepareReaderWordCorrection()>Sélectionner un mot à corriger</button><button class="btn" onclick="restoreReaderOCR()">Restaurer OCR/index</button><button class="btn" onclick="exportReaderText()">Exporter TXT</button><button class="btn" onclick="runCorpusOCR()" '+(state.corpusOcrBusy?'disabled':'')+'>OCR de l’image</button></div>'+renderWordCorrectionPanel('corpus','readerCorrection','applyReaderWordCorrection')+'</article>'}const targetLines=txt.split(/\r?\n/);const targetLineText=Number.isInteger(state.readerTargetLine)?(targetLines[state.readerTargetLine]||''):'';const targetPanel=targetLineText?'<article class="card search-target"><span class="eyebrow">Passage trouvé · ligne '+(state.readerTargetLine+1)+'</span><p dir="auto" class="artext">'+esc(targetLineText.trim())+'</p><button class="btn" onclick="setReaderMode(\'text\')">Lire dans la transcription</button><button class="btn" onclick="setReaderMode(\'image\')">Voir le scan original</button></article>':'';return shell('<div class="readerbar"><button class="btn" onclick="nav(\'books\')">← Corpus</button><strong>'+b.name+'</strong><span class="pager"><button class="iconbtn" type="button" aria-label="Page précédente" onclick="scrollCorpusToPage(state.p-1)">‹</button><span id="readerPageCounter">p. '+state.p+'/'+b.pages+'</span><button class="iconbtn" type="button" aria-label="Page suivante" onclick="scrollCorpusToPage(state.p+1)">›</button></span><button class="iconbtn" onclick="toggleBookmark()">'+(isBookmarked()?'★':'☆')+'</button>'+(b.textOnly?'':'<button class="btn" onclick="setReaderMode(\\\'scroll\\\')">Défilement</button><button class="btn" onclick="setReaderMode(\\\'image\\\')">Original</button>')+'<button class="btn" onclick="setReaderMode(\\\'text\\\')">Texte</button></div><main class="reader">'+targetPanel+'<div class="page-wrap">'+content+'</div><div class="reader-tools"><button class="btn" onclick="manualPassage()">Saisir un passage pour calcul</button>'+(b.textOnly?'':'<button class="btn" onclick="runCorpusOCR()" '+(state.corpusOcrBusy?'disabled':'')+'>OCR de cette page image</button><button class="btn" onclick="prepareOCROffline()" '+(state.ocrPrepareBusy?'disabled':'')+'>Préparer OCR hors connexion</button>')+'<p id="ocrPrepareProgress" class="muted" role="status" aria-live="polite" aria-atomic="true">'+esc(state.ocrPrepareProgress?.status||'Précharge le moteur et les modèles arabe/français.')+'</p><progress id="ocrPrepareBar" aria-label="Préparation du moteur OCR et des modèles hors connexion" max="100" value="'+(state.ocrPrepareProgress?.percent||0)+'" style="width:100%;'+(state.ocrPrepareBusy||state.ocrPrepareProgress?.percent?'':'display:none')+'"></progress>'+(txt?'<button class="btn gold" onclick="useWholePage()">Calculer la page OCR</button><button class="btn" onclick="selectOCR()">Calculer la sélection</button>':'')+'<p id="corpusOcrProgress" class="muted" role="status" aria-live="polite" aria-atomic="true">'+(state.corpusOcrBusy?'OCR en cours…':'OCR image local; première utilisation télécharge moteur/modèles.')+'</p><progress id="corpusOcrBar" aria-label="Progression OCR de la page du livre" max="100" value="0" style="width:100%;'+(state.corpusOcrBusy?'':'display:none')+'"></progress></div>'+(mode==='image'&&txt?'<article class="card"><div class="eyebrow">'+textCardLabel+' · p.'+state.p+(confidence?' · confiance indicative '+confidence+'%':'')+'</div><p class="ocr-note">'+textCardNote+'</p><div id="ocrtext" class="ocrtext" tabindex="0" dir="auto">'+uncertainTextMarkup(txt,uncertainWords)+'</div><button class="btn" onclick="setReaderMode(\'text\')">Lire / corriger en texte</button></article>':'')+'</main>')}function abjad(){const r=calc();return shell(`<main class="section"><div class="section-head"><div><h1>Calcul Abjad Maghrébi</h1><p>Table fixe · pivot 2049 · calcul reproductible</p></div><button class="btn" onclick="nav('method')">Méthode</button></div><textarea id="txt" class="input artext" rows="6" placeholder="أدخل النص العربي هنا">${esc(state.text)}</textarea><div class="options"><label><input id="norm" type="checkbox" ${state.normalize?'checked':''}> Normaliser les variantes</label><label><input id="shadda" type="checkbox" ${state.shadda?'checked':''}> Compter la shadda ×2</label></div><div class="actions"><button class="btn gold" onclick="state.text=el('#txt').value;state.normalize=el('#norm').checked;state.shadda=el('#shadda').checked;pushCalcHistory();render()">Calculer</button><button class="btn" onclick="nav('analyse')">Master Expert</button><button class="btn" onclick="copyText(state.text)">Copier le texte</button></div>${state.text.trim()?result(r):`<div class="empty">Entrez ou collez un passage arabe. Vous pouvez aussi le sélectionner depuis le lecteur OCR.</div>`}</main>`)}
function result(r){return `<section class="result-stack"><div class="stats4"><div class="stat"><small>PM</small><b>${r.total}</b></div><div class="stat"><small>Lettres</small><b>${r.letters}</b></div><div class="stat"><small>PM + 2049</small><b>${r.fused}</b></div><div class="stat"><small>Réduction</small><b>${r.root}</b></div></div><article class="card verify ${r.verified?'ok':'bad'}"><b>${r.verified?'✓ Trois contrôles concordants':'⚠ Contrôle à revoir'}</b><span>Somme directe · somme élémentaire · recomposition lettre par lettre</span></article><div class="grid cards4">${Object.entries(r.els).map(([k,v])=>`<div class="element ${k}"><b>${labelEl(k)}</b><strong>${v.sum}</strong><span>${v.count} lettres</span></div>`).join('')}</div><article class="card"><div class="split"><h3>Détail lettre par lettre</h3><span class="badge">Dominante : ${r.dom.map(labelEl).join(' / ')||'—'}</span></div><div class="letter-grid">${r.details.map((d,i)=>`<div class="letter"><span>${d.c}</span><b>${d.v}</b><small>${labelEl(d.e)}${d.source==='shadda'?' · shadda':''}</small></div>`).join('')}</div>${r.unknown.length?`<div class="warning">Caractères non comptés : ${esc(r.unknown.join(' '))}</div>`:''}</article></section>`}
function analyse(){const r=calc();const astro=state.expert.date?astroReport(state.expert):null;return shell(`<main class="section"><div class="section-head"><div><h1>Master Expert</h1><p>Rapport en six sections · vérification ×3 · source-grounded</p></div><button class="btn" onclick="nav('abjad')">← Calcul</button></div><textarea id="etxt" class="input artext" rows="5" placeholder="Texte ou passage arabe">${esc(state.text)}</textarea><div class="grid cards5"><label class="field">Date<input id="adate" type="date" value="${esc(state.expert.date)}"></label><label class="field">Heure<input id="atime" type="time" value="${esc(state.expert.time)}"></label><label class="field">Latitude<input id="alat" type="number" step="0.0001" value="${esc(state.expert.lat)}"></label><label class="field">Longitude<input id="alon" type="number" step="0.0001" value="${esc(state.expert.lon)}"></label><label class="field">UTC offset<input id="atz" type="number" step="0.5" value="${esc(state.expert.tz)}"></label></div><div class="actions"><button class="btn gold" onclick="saveExpert();state.text=el('#etxt').value;pushCalcHistory();render()">Produire / actualiser</button>${state.text?`<button class="btn" onclick="exportReport()">Exporter le rapport</button><button class="btn" onclick="copyReport()">Copier le rapport</button>`:''}</div>${state.text.trim()?expertSections(r,astro):`<div class="empty">Saisissez un passage pour générer les six sections.</div>`}</main>`)}
function saveExpert(){state.expert={date:el('#adate').value,time:el('#atime').value,lat:el('#alat').value,lon:el('#alon').value,tz:el('#atz').value};save()}
function sourceRef(){return state.book?`${books[state.book].name}, page ${state.p}`:'saisie manuelle — aucune source de page déclarée'}
function expertSections(r,astro){const source=sourceRef();const sections=[
`<article class="card"><div class="section-num">01</div><h2>Identification et Sélection Sacrée</h2><p class="artext">${esc(r.input)}</p><p><b>Référence :</b> ${esc(source)}</p><div class="warning"><b>Verset coranique :</b> non sélectionné automatiquement. Le corpus coranique n’est pas fourni dans les sources embarquées ; aucun verset, translittération ou traduction n’est inventé.</div></article>`,
`<article class="card"><div class="section-num">02</div><h2>Décomposition quantitative</h2><p><b>${r.letters}</b> lettres · <b>PM ${r.total}</b> · fusion <b>${r.fused}</b>.</p><div class="table"><div>N°</div><div>Lettre</div><div>Valeur</div><div>Élément</div>${r.details.map((d,i)=>`<div>${i+1}</div><div class="ar">${d.c}</div><div>${d.v}</div><div>${labelEl(d.e)}</div>`).join('')}</div></article>`,
`<article class="card"><div class="section-num">03</div><h2>Fusion théurgique</h2><div class="stats4"><div class="stat"><small>PM</small><b>${r.total}</b></div><div class="stat"><small>Pivot</small><b>${PIVOT}</b></div><div class="stat"><small>Fusion</small><b>${r.fused}</b></div><div class="stat"><small>Réduction</small><b>${r.root}</b></div></div><p class="muted">Le nombre opérationnel affiché est la réduction numérique de PM + 2049. Toute correspondance rituelle supplémentaire doit être explicitement sourcée.</p></article>`,
`<article class="card"><div class="section-num">04</div><h2>Balance élémentaire</h2><div class="grid cards4">${Object.entries(r.els).map(([k,v])=>`<div class="element ${k}"><b>${labelEl(k)}</b><strong>${v.sum}</strong><span>${v.count} lettres</span></div>`).join('')}</div><p><b>Charge dominante :</b> ${r.dom.map(labelEl).join(' / ')||'aucune'}</p></article>`,
`<article class="card"><div class="section-num">05</div><h2>Alignement cosmique et temporel</h2>${astro?renderAstro(astro):`<div class="warning">Renseignez date, heure, latitude, longitude et UTC offset. Le calcul astronomique est distinct de toute interprétation spirituelle.</div>`}</article>`,
`<article class="card"><div class="section-num">06</div><h2>Protocoles de Khatim</h2><div class="warning"><b>Mode documentaire strict.</b> Aucun jour, heure, encens, support ou outil n’est attribué au passage sans référence explicite dans les sources. Le document technique fourni est consultable dans « Sources » ; ses indications ne sont pas transformées en prescription universelle.</div>${technicalMatches(r.input)}</article>`]; return `<div class="expert">${sections.join('')}</div>`}
function technicalMatches(text){const terms=(text.match(/[\u0600-\u06FF]{3,}/g)||[]).slice(0,5);if(!TECH_TEXT||!terms.length)return '<p class="muted">Aucun extrait technique automatiquement relié à ce passage.</p>';const lines=TECH_TEXT.split(/\n+/).filter(Boolean);const hits=lines.filter(l=>terms.some(t=>l.includes(t))).slice(0,5);return hits.length?`<h4>Extraits techniques retrouvés</h4>${hits.map(x=>`<blockquote>${esc(x)}</blockquote>`).join('')}`:'<p class="muted">Aucun extrait technique correspondant n’a été retrouvé.</p>'}
function assistant(){return shell(`<main class="section"><div class="section-head"><div><h1>Assistant des sources</h1><p>Recherche, calcul et préparation du contexte Master Expert.</p></div><button class="btn" onclick="nav('sources')">Sources</button></div><article class="card"><p><b>Règle :</b> le moteur sépare les éléments attestés, les calculs, les interprétations et les lacunes. Il ne fabrique pas de références.</p></article><textarea id="q" class="input artext" rows="5" placeholder="Question ou texte arabe…">${esc(state.query)}</textarea><div class="actions"><button class="btn primary" onclick="answer()">Rechercher / calculer</button><button class="btn gold" onclick="askAI()">Interroger l’IA configurée</button></div><div id="ans"></div></main>`)}
function answer(){state.query=el('#q').value;const ar=(state.query.match(/[\u0600-\u06FF]+/g)||[]).join(' ');const r=ar?calc(ar,state.normalize,state.shadda):null;const hits=searchIndex(state.query).slice(0,12);el('#ans').innerHTML=`<article class="card answer"><h3>Résultat local</h3>${r?`<p>Segment arabe détecté : <b>PM ${r.total}</b> · ${r.letters} lettres · PM+2049 ${r.fused}.</p>`:''}${hits.length?`<h4>Passages retrouvés</h4>${hits.map(h=>`<button class="search-hit" onclick="openBook('${h.book}',${h.page})"><b>${books[h.book].name} · p.${h.page}</b><span>${esc(h.text.slice(0,280))}</span></button>`).join('')}`:'<p class="muted">Aucun passage indexé correspondant.</p>'}</article>`}
function search(){const hits=searchIndex(state.query);return shell(`<main class="section"><div class="section-head"><div><h1>Recherche OCR globale</h1><p>Recherchez un mot, une expression exacte ou plusieurs mots dans les transcriptions disponibles.</p></div><button class="btn" onclick="nav('books')">Corpus</button></div><div class="searchbar"><input id="sq" class="input" value="${esc(state.query)}" placeholder="Mot ou phrase en arabe, français ou turc" onkeydown="if(event.key==='Enter'){state.query=this.value;render()}"><button class="btn gold" onclick="state.query=el('#sq').value;render()">Rechercher</button></div><div class="options"><label><input type="radio" name="searchMode" value="phrase" ${state.searchMode==='phrase'?'checked':''} onchange="state.searchMode=this.value;render()"> Expression exacte</label><label><input type="radio" name="searchMode" value="words" ${state.searchMode==='words'?'checked':''} onchange="state.searchMode=this.value;render()"> Tous les mots</label></div><p class="muted">${hits.length} passage(s) trouvé(s). Les lignes sont des segments OCR, pas nécessairement des vers certifiés. L’index est limité aux textes actuellement transcrits.</p>${hits.map(h=>`<article class="card search-result"><div><span class="eyebrow">${books[h.book]?.name||h.book} · page ${h.page} · ${h.lineIndex<0?'passage multi-ligne':'ligne '+(h.lineIndex+1)}</span><p class="artext" dir="${h.direction}">${esc(h.text)}</p><small class="muted">${esc(h.provenance||'OCR')} · ${h.matchMode==='phrase-page'?'expression répartie sur plusieurs lignes':state.searchMode==='phrase'?'expression exacte':'tous les mots'}</small></div><button class="btn primary" onclick="openBook('${h.book}',${h.page},${h.lineIndex})">Ouvrir ce passage</button></article>`).join('')|| (state.query.trim()?'<div class="card empty">Aucun passage trouvé dans les transcriptions disponibles. Essayez une variante orthographique ou le mode « Tous les mots ».</div>':'<div class="card empty">Saisissez un mot ou une phrase pour commencer.</div>')}</main>`)}
function searchIndex(q){const merged=new Map(OCR_INDEX.map(x=>[x.book+'-'+x.page,{...x,text:getPageText(x.book,x.page)}]));Object.entries(state.pageOCR).forEach(([key,item])=>{const [book,page]=key.split('-');merged.set(key,{book,page:Number(page),text:getPageText(book,Number(page)),source:'OCR local'})});Object.entries(state.pageCorrections).forEach(([key,text])=>{const [book,page]=key.split('-');merged.set(key,{book,page:Number(page),text,source:'correction locale'})});return searchCorpusPages([...merged.values()],q,state.searchMode).slice(0,250)}
function method(){return shell(`<main class="section"><div class="section-head"><div><h1>Méthode de calcul</h1><p>Paramètres mathématiques verrouillés par le cahier des charges.</p></div></div><article class="card"><h2>Abjad Maghrébi</h2><div class="letter-grid">${Object.entries(ABJAD).map(([c,v])=>`<div class="letter"><span>${c}</span><b>${v}</b><small>${labelEl(LETTER_ELEMENT[c])}</small></div>`).join('')}</div></article><div class="grid cards4">${Object.entries(ELEMENTS).map(([k,v])=>`<article class="element ${k}"><b>${labelEl(k)}</b><span class="artext">${v}</span></article>`).join('')}</div><article class="card"><h3>Règles</h3><ul><li>Pivot fixe : <b>2049</b>.</li><li>Normalisation optionnelle : أ/إ/آ/ٱ→ا, ة→ه, ى→ي, ؤ→و, ئ→ي.</li><li>Harakat et tatweel ignorés.</li><li>Chaque caractère hors table est signalé et non compté.</li><li>Shadda : par défaut ignorée ; option ×2 explicitement activable.</li></ul></article></main>`)}
function sources(){return shell(`<main class="section"><div class="section-head"><div><h1>Sources</h1><p>Inventaire documentaire embarqué.</p></div></div><div class="grid cards2">${Object.entries(books).map(([id,b])=>`<article class="card"><span class="eyebrow">${b.pages} pages</span><h2>${b.name}</h2><p class="artext">${b.ar}</p><p>${esc(b.source)}</p><button class="btn" onclick="openBook('${id}')">Voir les pages</button></article>`).join('')}</div><article class="card"><h2>Source technique</h2><p>Le Kashkūl fourni est conservé comme document méthodologique, sans être présenté comme preuve scientifique.</p><div class="actions"><a class="btn" href="assets/technique.pdf" target="_blank">Voir le PDF original</a><button class="btn gold" onclick="openPdfFromUrl('assets/technique.pdf','Document technique')">Lire en texte / OCR</button></div>${TECH_TEXT?`<details><summary>Texte extractible disponible</summary><pre class="source-text">${esc(TECH_TEXT.slice(0,12000))}</pre></details>`:''}</article></main>`)}
function settings(){return shell(`<main class="section"><div class="section-head"><div><h1>Paramètres</h1><p>Préférences, données locales et connexion IA optionnelle.</p></div></div><article class="card"><h3>Calcul</h3><label><input type="checkbox" ${state.normalize?'checked':''} onchange="state.normalize=this.checked;save()"> Normalisation arabe</label><br><label><input type="checkbox" ${state.shadda?'checked':''} onchange="state.shadda=this.checked;save()"> Compter la shadda ×2</label></article><article class="card"><h3>IA Master Expert</h3><p class="muted">Pour une IA distante, utilisez idéalement un proxy serveur. Ne distribuez jamais une clé secrète dans une APK publique.</p><label class="field">Endpoint<input id="aiEndpoint" class="input" value="${esc(state.ai.endpoint)}" placeholder="https://…/v1/chat/completions"></label><label class="field">Modèle<input id="aiModel" class="input" value="${esc(state.ai.model)}"></label><label class="field">Clé API<input id="aiKey" type="password" class="input" value="${esc(state.ai.key)}"></label><button class="btn gold" onclick="state.ai={endpoint:el('#aiEndpoint').value.trim(),model:el('#aiModel').value.trim(),key:el('#aiKey').value};save();alert('Configuration enregistrée localement.')">Enregistrer</button></article><article class="card"><h3>Données</h3><div class="actions"><button class="btn" onclick="downloadData()">Exporter mes données</button><button class="btn" onclick="document.querySelector('#importFile').click()">Importer</button><button class="btn danger" onclick="clearLocalData()">Effacer les données locales</button></div><input id="importFile" type="file" accept="application/json" hidden onchange="importData(this.files[0])"></article></main>`)}
function downloadData(){const d={version:'1.1.0',bookmarks:state.bookmarks,history:state.history,translations:state.translations,expert:state.expert,theme:state.theme,pageCorrections:state.pageCorrections,pageOCR:state.pageOCR,readerMode:state.readerMode,readerFontSize:state.readerFontSize};downloadBlob('miftah-donnees.json',JSON.stringify(d,null,2),'application/json')}
async function importData(file){if(!file)return;try{const d=JSON.parse(await file.text());if(!d||typeof d!=='object'||Array.isArray(d))throw new Error('Format de sauvegarde invalide.');const core=await import('./pdf-reader-core.js');const isRecord=v=>v&&typeof v==='object'&&!Array.isArray(v);if(Array.isArray(d.bookmarks))state.bookmarks=d.bookmarks.filter(x=>isRecord(x)&&core.isValidCorpusOCRTarget(x.book,x.p)).map(x=>({book:x.book,p:x.p}));if(Array.isArray(d.history))state.history=d.history.filter(x=>isRecord(x)&&((x.kind==='page'&&core.isValidCorpusOCRTarget(x.book,x.p))||(x.kind==='calc'&&typeof x.text==='string'&&Number.isFinite(x.total)))).map(x=>x.kind==='page'?{kind:'page',book:x.book,p:x.p,date:typeof x.date==='string'?x.date:null}:{kind:'calc',text:x.text,total:x.total,date:typeof x.date==='string'?x.date:null}).slice(0,100);if(isRecord(d.translations))state.translations=d.translations;if(isRecord(d.expert))state.expert={date:typeof d.expert.date==='string'?d.expert.date:'',time:typeof d.expert.time==='string'?d.expert.time:'12:00',lat:typeof d.expert.lat==='string'?d.expert.lat:'5.36',lon:typeof d.expert.lon==='string'?d.expert.lon:'-4.01',tz:typeof d.expert.tz==='string'?d.expert.tz:'0'};if(d.theme==='clair'||d.theme==='sombre')state.theme=d.theme;if(isRecord(d.pageCorrections))state.pageCorrections=core.sanitizeCorpusCorrectionMap(d.pageCorrections);if(isRecord(d.pageOCR))state.pageOCR=core.sanitizeCorpusOCRMap(d.pageOCR);if(d.readerMode==='image'||d.readerMode==='text')state.readerMode=d.readerMode;if(Number.isFinite(d.readerFontSize))state.readerFontSize=Math.max(18,Math.min(42,Math.round(d.readerFontSize)));save();const mod=await import('./pdf-reader.js');let failed=0;for(const [key,item] of Object.entries(state.pageOCR)){const target=core.parseCorpusOCRKey(key);if(!target){failed++;continue}try{state.pageOCR[key]=await mod.saveCorpusOCR(target.book,target.page,item)}catch{failed++}}render();alert(failed?'Import terminé; '+failed+' page(s) OCR ignorée(s) ou non restaurée(s).':'Import des données terminé.')}catch(e){alert('Fichier de données invalide : '+(e?.message||'erreur de lecture'))}}
async function clearLocalData(){if(confirm('Effacer favoris, historique, corrections, PDF importés et préférences locales ?')){['miftah-theme','miftah-bookmarks','miftah-history','miftah-translations','miftah-expert','miftah-ai','miftah-page-corrections','miftah-reader-mode','miftah-reader-font-size'].forEach(k=>localStorage.removeItem(k));try{const mod=await import('./pdf-reader.js');await mod.clearDocuments()}catch{}location.reload()}}
function copyText(t){navigator.clipboard?.writeText(t||'').then(()=>alert('Texte copié.')).catch(()=>alert('Copie non disponible sur cet appareil.'))}
function reportText(){const r=calc();const a=state.expert.date?astroReport(state.expert):null;return `MIFTAH AL-HURUF — RAPPORT MASTER EXPERT\nVersion 1.0.0\n\nSOURCE\n${sourceRef()}\n\nTEXTE\n${r.input}\n\n1. IDENTIFICATION ET SÉLECTION SACRÉE\nLe corpus coranique n’est pas embarqué : aucun verset n’est inventé.\n\n2. DÉCOMPOSITION QUANTITATIVE\nLettres: ${r.letters}\nPM: ${r.total}\nVérification ×3: ${r.verified?'OK':'À REVOIR'}\n${r.details.map((d,i)=>`${i+1}. ${d.c} = ${d.v} = ${labelEl(d.e)}`).join('\n')}\n\n3. FUSION THÉURGIQUE\nPM + 2049 = ${r.fused}\nRéduction = ${r.root}\n\n4. BALANCE ÉLÉMENTAIRE\n${Object.entries(r.els).map(([k,v])=>`${labelEl(k)}: ${v.count} lettres / ${v.sum}`).join('\n')}\nDominante: ${r.dom.map(labelEl).join(', ')||'aucune'}\n\n5. ALIGNEMENT COSMIQUE ET TEMPOREL\n${a?astroText(a):'Données date/heure/coordonnées non fournies.'}\n\n6. PROTOCOLES DE KHATIM\nAucun protocole spécifique n’est attribué sans référence explicite dans les sources.\n`}
function copyReport(){copyText(reportText())}
function exportReport(){downloadBlob('miftah-rapport-master-expert.txt',reportText(),'text/plain;charset=utf-8')}
function downloadBlob(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function buildRagPrompt(q){const hits=searchIndex(q).slice(0,12);const ctx=hits.map(h=>`[${books[h.book].name}, p.${h.page}]\n${h.text}`).join('\n\n');const r=calc((q.match(/[\u0600-\u06FF]+/g)||[]).join(' '),true,state.shadda);return `Tu es le Master Expert de Miftah al-Huruf. Réponds en français. Produis exactement six sections : 1 Identification et Sélection Sacrée, 2 Décomposition quantitative, 3 Fusion théurgique, 4 Balance élémentaire, 5 Alignement cosmique/temporel, 6 Protocoles de Khatim. Vérifie les calculs au moins trois fois. Distingue strictement faits sourcés, calculs, interprétations et informations absentes. N’invente jamais une référence, un verset, une traduction, une attribution ou un protocole. Abjad Maghrébi: ا1 ب2 ج3 د4 ه5 و6 ز7 ح8 ط9 ي10 ك20 ل30 م40 ن50 ص60 ع70 ف80 ض90 ق100 ر200 س300 ت400 ث500 خ600 ذ700 ظ800 غ900 ش1000. Pivot 2049. Question: ${q}\nPM détecté: ${r.total}; PM+2049: ${r.fused}.\nCONTEXTE SOURCE:\n${ctx||'[aucun passage indexé pertinent]'}`}
async function askAI(){const q=el('#q')?.value||state.query;if(!q)return;const box=el('#ans');if(!state.ai.endpoint){box.innerHTML='<div class="warning">Aucun endpoint IA configuré. Le moteur local reste disponible.</div>';return}box.innerHTML='<div class="card">Interrogation…</div>';try{const h={'Content-Type':'application/json'};if(state.ai.key)h.Authorization='Bearer '+state.ai.key;const body={model:state.ai.model,messages:[{role:'system',content:'Source-grounded only. Never invent missing facts.'},{role:'user',content:buildRagPrompt(q)}],temperature:0.1};const res=await fetch(state.ai.endpoint,{method:'POST',headers:h,body:JSON.stringify(body)});if(!res.ok)throw new Error('HTTP '+res.status);const d=await res.json();const text=d?.choices?.[0]?.message?.content||d?.output_text||JSON.stringify(d);box.innerHTML=`<article class="card"><h3>Réponse Master Expert IA</h3><div class="prose">${esc(text)}</div></article>`}catch(e){box.innerHTML=`<div class="warning">Échec IA : ${esc(e.message)}</div>`}}
function searchGlobal(){state.query=el('#globalSearch')?.value||'';nav('search')}
// Astronomy — deterministic solar/lunar approximation and traditional planetary-hour sequence.
const RAD=Math.PI/180,DEG=180/Math.PI;
function jdFromDate(d){return d.getTime()/86400000+2440587.5}
function sunPos(jd){const T=(jd-2451545)/36525;const L=(280.46646+36000.76983*T+0.0003032*T*T)%360;const M=(357.52911+35999.05029*T-0.0001537*T*T)%360;const C=(1.914602-0.004817*T-0.000014*T*T)*Math.sin(M*RAD)+(0.019993-0.000101*T)*Math.sin(2*M*RAD)+0.000289*Math.sin(3*M*RAD);const lon=(L+C+360)%360;const eps=23.439291-0.0130042*T;const dec=Math.asin(Math.sin(eps*RAD)*Math.sin(lon*RAD))*DEG;return{lon,dec}}
function equationOfTime(jd){const T=(jd-2451545)/36525,e=.016708634-.000042037*T,L0=(280.46646+36000.76983*T)%360,ob=23.439291-.0130042*T,y=Math.tan(ob*RAD/2)**2,L=L0*RAD,M=(357.52911+35999.05029*T)*RAD;const E=y*Math.sin(2*L)-2*e*Math.sin(M)+4*e*y*Math.sin(M)*Math.cos(2*L)-.5*y*y*Math.sin(4*L)-1.25*e*e*Math.sin(2*M);return E*DEG*4}
function solarTimes(date,lat,lon,tz){const jd=jdFromDate(date),sp=sunPos(jd),lr=lat*RAD,cosH=(Math.cos(90.833*RAD)-Math.sin(lr)*Math.sin(sp.dec*RAD))/(Math.cos(lr)*Math.cos(sp.dec*RAD));if(cosH>1||cosH<-1)return null;const H=Math.acos(cosH)*DEG/15,noon=720-4*lon-equationOfTime(jd)+tz*60;return{sunrise:noon-60*H,sunset:noon+60*H,noon}}
function moonAge(date){const syn=29.530588853,ref=Date.UTC(2000,0,6,18,14);return (((date.getTime()-ref)/86400000)%syn+syn)%syn}
function moonPhase(a){return a<1.845?'Nouvelle Lune':a<7.382?'Premier croissant':a<9.227?'Premier quartier':a<14.765?'Gibbeuse croissante':a<16.610?'Pleine Lune':a<22.148?'Gibbeuse décroissante':a<23.993?'Dernier quartier':a<29.531?'Dernier croissant':'Nouvelle Lune'}
const planets=['Saturne','Jupiter','Mars','Soleil','Vénus','Mercure','Lune'];const rulers=['Soleil','Lune','Mars','Mercure','Jupiter','Vénus','Saturne'];
function astroReport(c){if(!c.date)return null;const [y,m,d]=c.date.split('-').map(Number),[hh,mm]=(c.time||'12:00').split(':').map(Number),tz=Number(c.tz||0),lat=Number(c.lat),lon=Number(c.lon);const utc=new Date(Date.UTC(y,m-1,d,hh,mm)-tz*3600000),sp=sunPos(jdFromDate(utc)),age=moonAge(utc),times=solarTimes(utc,lat,lon,tz),dow=utc.getUTCDay(),dayPlanet=rulers[dow];let ph=null;if(times){const mins=hh*60+mm,rise=times.sunrise,set=times.sunset,daylen=set-rise;if(mins>=rise&&mins<set){const i=Math.min(11,Math.floor((mins-rise)/(daylen/12)));ph={type:'diurne',index:i+1,planet:planets[(planets.indexOf(dayPlanet)+i)%7],duration:daylen/12}}else{const nightlen=1440-daylen,elapsed=mins>=set?mins-set:mins+(1440-set),i=Math.min(11,Math.floor(elapsed/(nightlen/12)));ph={type:'nocturne',index:i+1,planet:planets[(planets.indexOf(dayPlanet)+12+i)%7],duration:nightlen/12}}}return{date:c.date,time:c.time,lat,lon,tz,longitude:sp.lon,sign:['Bélier','Taureau','Gémeaux','Cancer','Lion','Vierge','Balance','Scorpion','Sagittaire','Capricorne','Verseau','Poissons'][Math.floor(sp.lon/30)],age,phase:moonPhase(age),dayPlanet,times,planetaryHour:ph}}
function fmtMin(v){if(v==null)return'—';v=((v%1440)+1440)%1440;return `${String(Math.floor(v/60)).padStart(2,'0')}:${String(Math.round(v%60)).padStart(2,'0')}`}
function astroText(a){return `Soleil: ${a.sign}, longitude ${a.longitude.toFixed(2)}°. Lune: ${a.phase}, âge ${a.age.toFixed(2)} j. Jour: ${a.dayPlanet}. Lever/coucher: ${a.times?fmtMin(a.times.sunrise)+' / '+fmtMin(a.times.sunset):'non calculable'}. Heure planétaire: ${a.planetaryHour?`${a.planetaryHour.type} ${a.planetaryHour.index}/12 · ${a.planetaryHour.planet}`:'non calculable'}.`}
function renderAstro(a){return `<div class="astro-grid"><div><b>Signe solaire</b><strong>${a.sign}</strong><span>${a.longitude.toFixed(2)}°</span></div><div><b>Cycle lunaire</b><strong>${a.phase}</strong><span>âge ${a.age.toFixed(2)} j</span></div><div><b>Jour</b><strong>${a.dayPlanet}</strong><span>gouverneur traditionnel</span></div><div><b>Lever / coucher</b><strong>${a.times?fmtMin(a.times.sunrise)+' / '+fmtMin(a.times.sunset):'—'}</strong><span>heure locale</span></div><div><b>Heure planétaire</b><strong>${a.planetaryHour?`${a.planetaryHour.type} ${a.planetaryHour.index}/12`: '—'}</strong><span>${a.planetaryHour?.planet||''}</span></div></div><p class="muted">Calcul astronomique approximatif déterministe à partir des paramètres fournis. Les correspondances spirituelles ne sont pas présentées comme des faits astronomiques.</p>`}
async function loadData(){try{const searchModule=await import('./library-search.js');if(typeof searchModule.searchCorpusPages==='function')searchCorpusPages=searchModule.searchCorpusPages}catch{}try{OCR_INDEX=await fetch('data/ocr-index.json').then(r=>r.json())}catch{}try{MANUAL_IDRISSIYA=await fetch('data/idrissiya-manual-transcription.json').then(r=>r.json()).then(d=>Array.isArray(d.pages)?d.pages:[])}catch{MANUAL_IDRISSIYA=[]}try{MANUAL_DJALDJALOUTIYA=await fetch('data/djaldjaloutiya-manual-transcription.json').then(r=>r.json()).then(d=>Array.isArray(d.pages)?d.pages:[])}catch{MANUAL_DJALDJALOUTIYA=[]}for(const page of MANUAL_DJALDJALOUTIYA){OCR_INDEX.push({book:'djaldjaloutiya',page:page.page,text:page.text,source:'Transcription intégrale fournie par l’utilisateur',provenance:'Transcription intégrale fournie par l’utilisateur',extraction:'manual-full-transcription',language:'ara',direction:'rtl',verificationStatus:'transcription utilisateur · non vérifiée'})}try{MANUAL_QASIDAS=await fetch('data/three-qasidas-manual-transcription.json').then(r=>r.json()).then(d=>Array.isArray(d.pages)?d.pages:[])}catch{MANUAL_QASIDAS=[]}for(const page of MANUAL_QASIDAS){OCR_INDEX.push({book:'qasidas',page:page.page,text:page.text,source:'Transcription extraite de Al Bourda.docx',provenance:'Document fourni par l’utilisateur',extraction:'manual-full-transcription',language:'ara',direction:'rtl',verificationStatus:'transcription utilisateur · non vérifiée',sourceLabel:page.sourceLabel})}try{TECH_TEXT=await fetch('data/technical-text.txt').then(r=>r.text())}catch{}try{const mod=await import('./pdf-reader.js');state.highlightUncertainTokens=mod.highlightUncertainTokens;state.findExactOCRTokenRange=mod.findExactOCRTokenRange;state.mapOcrGeometryToTextRanges=mod.mapOcrGeometryToTextRanges;state.pdfLibraryDocs=await mod.listDocuments();const corpus=await mod.listCorpusOCR();state.pageOCR=Object.fromEntries(corpus.map(x=>[x.book+'-'+x.page,x]));let migrated=false;for(const record of corpus){const key=record.book+'-'+record.page;if(record.correction!=null&&!Object.prototype.hasOwnProperty.call(state.pageCorrections,key)){state.pageCorrections[key]=record.correction;migrated=true}}if(migrated)save()}catch{}render()}
function render(){const map={home,books:booksPage,chapters,reader,pdfImport,pdfReader,abjad,analyse,assistant,search,settings,method,sources};const fn=map[state.page]||home;if(state.page==='reader'&&state.readerMode==='scroll'&&!Number.isInteger(state.readerScrollTarget))state.readerScrollTarget=state.p;document.getElementById('root').innerHTML=fn();if(state.page==='reader'&&state.readerMode==='scroll'&&Number.isInteger(state.readerScrollTarget)){const target=el('#corpus-page-'+state.readerScrollTarget);if(target){target.scrollIntoView({block:'start'});state.readerScrollTarget=null}observeCorpusScrollPages()}else if(state.readerScrollObserver){state.readerScrollObserver.disconnect();state.readerScrollObserver=null}if(state.page==='pdfReader'&&state.importedPdfMode==='image')renderImportedPdfCanvas();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})}
loadData();
