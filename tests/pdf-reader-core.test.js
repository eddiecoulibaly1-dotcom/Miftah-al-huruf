import test from 'node:test';
import { readFile } from 'node:fs/promises';import assert from 'node:assert/strict';import {assessOCRQuality,assessTextLayerQuality,extractPageText,extractUncertainWords,normalizeSearchText,searchPages,classifyExtractedPage,getPdfOCRBatchTargets,offlineResourceReport,clonePdfBytesForWorker,projectStoredPdfPage,hasCachedTesseractCorePair,isOfflineAssetResponseUsable,highlightUncertainTokens,detectTextDirection,mergeOCRPageResult,mergeCorpusCorrectionMetadata,parseCorpusOCRKey,isValidCorpusOCRTarget,sanitizeCorpusOCRMap,sanitizeCorpusCorrectionMap,isValidPdfPageNumber,computeOcrRenderScale,preflightPdfImport,MAX_PDF_IMPORT_BYTES,PDF_IMPORT_STORAGE_RESERVE_BYTES,validatePdfPageCount,MAX_PDF_PAGE_COUNT,normalizeOCRConfidence,normalizeOcrWordGeometry,findExactOCRTokenRange,replaceExactWordRange,mapOcrGeometryToTextRanges,isCurrentPdfRenderRequest,sanitizeOcrWordGeometry,sanitizeCorpusOCRRecord,sanitizeCorrectionHistory,appendCorrectionHistory,MAX_CORRECTION_HISTORY_ENTRIES,cleanupPdfPageSafely,safelyDestroyPdfResource,openPdfDocumentSafely,mergePdfPageCheckpoint,createSerialTaskQueue,notifyProgressSafely} from '../pdf-reader-core.js';
test('mobile PDF import preflight rejects empty and oversized files before reading',()=>{
 assert.equal(preflightPdfImport(0).code,'invalid-size');
 assert.equal(preflightPdfImport(NaN).code,'invalid-size');
 assert.equal(preflightPdfImport(MAX_PDF_IMPORT_BYTES+1).code,'size-limit');
 assert.equal(preflightPdfImport(MAX_PDF_IMPORT_BYTES+1).ok,false);
});
test('mobile PDF page-count guard accepts the 216-page technical source and rejects pathological documents',()=>{
 assert.equal(validatePdfPageCount(216).ok,true);
 assert.equal(validatePdfPageCount(MAX_PDF_PAGE_COUNT).ok,true);
 assert.equal(validatePdfPageCount(MAX_PDF_PAGE_COUNT+1).code,'page-limit');
 assert.equal(validatePdfPageCount(0).code,'invalid-page-count');
 assert.equal(validatePdfPageCount(1.5).code,'invalid-page-count');
});

test('mobile PDF import preflight requires a storage reserve when quota is known',()=>{
 const fileSize=5*1024*1024;
 const required=fileSize+PDF_IMPORT_STORAGE_RESERVE_BYTES;
 assert.equal(preflightPdfImport(fileSize,{quota:100*1024*1024,usage:100*1024*1024-required+1}).code,'storage-low');
 assert.equal(preflightPdfImport(fileSize,{quota:100*1024*1024,usage:100*1024*1024-required}).ok,true);
 assert.equal(preflightPdfImport(fileSize,null).ok,true,'unknown quota is allowed but the mobile size cap remains');
 assert.equal(preflightPdfImport(fileSize,{quota:10,usage:20}).ok,true,'invalid estimate is ignored rather than blocking');
});
test('extraction joins items while respecting line breaks',()=>{assert.equal(extractPageText([{str:'بسم',hasEOL:false},{str:'الله',hasEOL:true},{str:'الرحمن',hasEOL:true}]),'بسم الله\nالرحمن')});
test('search normalizes Arabic diacritics and alef variants',()=>{assert.deepEqual(searchPages([{page:1,text:'إِنَّ اللهَ'}],'ان الله').map(x=>x.page),[1]);assert.equal(normalizeSearchText('ى ة'),'ي ه')});
test('search normalizes Persian keyboard yeh and keheh for Arabic lookup without rewriting source',()=>{
 const source='هذا کِی نصٌّ عربي';
 assert.equal(normalizeSearchText('کِی'),'كي');
 assert.deepEqual(searchPages([{page:14,text:source}],'كي').map(page=>page.page),[14]);
 assert.deepEqual(searchPages([{page:15,text:'هذا كي نص عربي'}],'کِی').map(page=>page.page),[15]);
 assert.equal(source,'هذا کِی نصٌّ عربي','lookup normalization must not rewrite the original transcription');
});

test('search expands Arabic presentation-form ligatures for lookup without changing the source',()=>{
 const allahLigature='\uFDF2';
 const lamAlefLigature='\uFEFB';
 const source='ذكر '+allahLigature+' ثم '+lamAlefLigature+' نص عربي';
 assert.equal(normalizeSearchText(allahLigature),'الله');
 assert.equal(normalizeSearchText(lamAlefLigature),'لا');
 const result=searchPages([{page:16,text:source}], 'الله لا');
 assert.deepEqual(result.map(page=>page.page),[16]);
 assert.equal(result[0].direction,'rtl');
 assert.equal(source,'ذكر '+allahLigature+' ثم '+lamAlefLigature+' نص عربي','search compatibility normalization must not rewrite stored OCR');
});
test('OCR confidence is normalized to a bounded percentage and unknown remains null',()=>{
 assert.equal(normalizeOCRConfidence(86.26),86.3);
 assert.equal(normalizeOCRConfidence('54.5'),54.5);
 assert.equal(normalizeOCRConfidence(-7),0);
 assert.equal(normalizeOCRConfidence(130),100);
 for(const unknown of [null,undefined,'',false,'NaN',NaN,Infinity,-Infinity]) assert.equal(normalizeOCRConfidence(unknown),null);
 const quality=assessOCRQuality('Texte OCR assez long pour une vérification fiable',null);
 assert.equal(quality.confidence,null);
 assert.ok(!quality.flags.includes('confiance OCR basse'));
 assert.ok(quality.flags.includes('confiance OCR indisponible'));
 assert.equal(quality.needsReview,true);
 assert.deepEqual(extractUncertainWords([{text:'bad',confidence:-3},{text:'high',confidence:120},{text:'unknown',confidence:'NaN'}]),[{text:'bad',confidence:0}]);
});

test('OCR word geometry is normalized to page coordinates without changing reading order or text', () => {
  const geometry = normalizeOcrWordGeometry([
    { text: 'بسم', confidence: 91.25, bbox: { x0: 10, y0: 20, x1: 30, y1: 40 }, block_num: 1, par_num: 2, line_num: 3, word_num: 1 },
    { text: 'نص', confidence: 42, bbox: { x0: -5, y0: 10, x1: 15, y1: 30 }, block_num: 1, par_num: 2, line_num: 3, word_num: 2 },
    { text: 'invalid', confidence: 80, bbox: { x0: 20, y0: 20, x1: 20, y1: 30 } },
    { text: '', confidence: 10, bbox: { x0: 1, y0: 1, x1: 4, y1: 4 } }
  ], 100, 100);
  assert.deepEqual(geometry.map(word => word.text), ['بسم', 'نص']);
  assert.deepEqual(geometry[0].bbox, { x: 0.1, y: 0.2, width: 0.2, height: 0.2 });
  assert.deepEqual(geometry[1].bbox, { x: 0, y: 0.1, width: 0.15, height: 0.2 });
  assert.equal(geometry[0].confidence, 91.3);
  assert.deepEqual(geometry[0].layout, { block: 1, paragraph: 2, line: 3, word: 1 });
  assert.deepEqual(normalizeOcrWordGeometry([], 0, 100), []);
});


test('PDF render generation guard rejects stale documents, pages, modes, views, and detached canvases', () => {
  const request = { generation: 7, documentId: 'doc-a', pageNo: 3, mode: 'image' };
  const active = {
    generation: 7, documentId: 'doc-a', pageNo: 3, mode: 'image',
    view: 'pdfReader', canvasConnected: true
  };
  assert.equal(isCurrentPdfRenderRequest(request, active), true);
  for (const patch of [
    { generation: 8 },
    { documentId: 'doc-b' },
    { pageNo: 4 },
    { mode: 'text' },
    { view: 'books' },
    { canvasConnected: false }
  ]) {
    assert.equal(isCurrentPdfRenderRequest(request, { ...active, ...patch }), false);
  }
  assert.equal(isCurrentPdfRenderRequest({ ...request, generation: 0 }, active), false);
});

test('PDF page rendering stages pixels and checks the generation before touching the visible canvas', async () => {
  const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
  const start = reader.indexOf('export async function renderPage(');
  const end = reader.indexOf('\n}\n', start) + 3;
  const renderFunction = reader.slice(start, end);
  assert.match(renderFunction, /stagingCanvas = document\.createElement\('canvas'\)/);
  const renderAt = renderFunction.indexOf('await page.render({ canvasContext: stagingContext, viewport }).promise;');
  const staleGuardAt = renderFunction.indexOf('if (!requestIsCurrent()) return { stale: true, width:', renderAt);
  const commitAt = renderFunction.indexOf('targetContext.drawImage(stagingCanvas, 0, 0)', staleGuardAt);
  assert.ok(renderAt >= 0 && staleGuardAt > renderAt && commitAt > staleGuardAt,
    'the staging render must finish, re-check its token, and only then paint the visible canvas');
  assert.match(renderFunction, /stagingCanvas\.width = 0;[\s\S]*stagingCanvas\.height = 0/);
});

test('PDF reader rechecks the render generation after the await before drawing the OCR overlay', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const start = app.indexOf('async function renderImportedPdfCanvas()');
  const end = app.indexOf('async function runPdfOCR()', start);
  const renderFunction = app.slice(start, end);
  const awaitAt = renderFunction.indexOf('await mod.renderPage(canvas, docId, pageNo, 1.35, isCurrent);');
  const guardAt = renderFunction.indexOf('if (!isCurrent()) return;', awaitAt);
  const overlayAt = renderFunction.indexOf('renderPdfWordOverlay(pageNo);', guardAt);
  assert.match(renderFunction, /\+\+state\.pdfRenderGeneration/);
  assert.ok(awaitAt >= 0 && guardAt > awaitAt && overlayAt > guardAt,
    'stale render completions must not draw word boxes on a newer page');
});

test('persisted OCR geometry is sanitized and bounded before projection or backup', () => {
  const valid = { text: 'كلمة', confidence: 40, bbox: { x: 0.1, y: 0.2, width: 0.2, height: 0.1 }, layout: { line: 2 } };
  const invalid = { text: 'bad', confidence: 90, bbox: { x: 0.9, y: 0.2, width: 0.2, height: 0.1 } };
  assert.deepEqual(sanitizeOcrWordGeometry([valid, invalid, null]), [valid]);
  const record = sanitizeCorpusOCRRecord({ text: 'OCR brut', wordGeometry: [valid, invalid] });
  assert.deepEqual(record.wordGeometry, [valid]);
  assert.deepEqual(projectStoredPdfPage({ page: 1, text: 'OCR brut', wordGeometry: [valid, invalid] }).wordGeometry, [valid]);
});

test('OCR refresh stores new word geometry while preserving manual correction metadata', () => {
  const previous = { page: 2, text: 'Old OCR', source: 'ocr', status: 'ocr', correction: 'Texte vérifié', correctionBaseText: 'Old OCR' };
  const nextGeometry = [{ text: 'New', confidence: 30, bbox: { x: 0.2, y: 0.3, width: 0.1, height: 0.1 } }];
  const merged = mergeOCRPageResult(previous, { text: 'New OCR', confidence: 70, wordGeometry: nextGeometry });
  assert.deepEqual(merged.wordGeometry, nextGeometry);
  assert.equal(merged.correction, 'Texte vérifié');
  assert.equal(merged.correctionNeedsReview, true);
});

test('unknown OCR confidence requires manual verification without assuming zero',()=>{const result=assessOCRQuality('Texte reconnu assez long pour la lecture et la vérification',null);assert.equal(result.confidence,null);assert.equal(result.needsReview,true);assert.ok(result.flags.includes('confiance OCR indisponible'));assert.ok(!result.flags.includes('confiance OCR basse'))});
test('OCR quality flags empty and noisy pages but remains indicative',()=>{assert.equal(assessOCRQuality('').needsReview,true);assert.equal(assessOCRQuality('١ ٢ ٣ ٤ ٥ ٦ abc').needsReview,true);assert.equal(assessOCRQuality('هذا نص عربي طويل نسبيا للقراءة',95).needsReview,false)});

test('Arabic Extended-A letters are counted for OCR quality and RTL direction',()=>{
 const extendedArabic=String.fromCodePoint(...Array.from({length:20},(_,index)=>0x08A0+index));
 const result=assessOCRQuality(extendedArabic,95);
 assert.equal(result.arabic,20);
 assert.equal(result.latin,0);
 assert.equal(result.letterRatio,1);
 assert.equal(result.needsReview,false,'valid Arabic extension letters must not be treated as OCR noise');
 assert.equal(detectTextDirection(extendedArabic),'rtl');
});

test('French and mixed Arabic-French OCR are not falsely flagged for script coverage',()=>{
 const french='Texte français reconnu correctement, avec accents et une phrase suffisamment longue.';
 const frenchQuality=assessOCRQuality(french,96);
 assert.equal(frenchQuality.needsReview,false);
 assert.ok(!frenchQuality.flags.includes('faible présence de scripts linguistiques attendus'));
 const mixed='بسم الله الرحمن الرحيم الحمد لله رب العالمين — texte français';
 const mixedQuality=assessOCRQuality(mixed,95);
 assert.equal(mixedQuality.needsReview,false);
 assert.equal(detectTextDirection(mixed),'rtl');
});

test('OCR noise metric counts Arabic and Persian digit forms',()=>{
 const quality=assessOCRQuality('12345 ١٢٣٤٥ ۱۲۳۴۵',20);
 assert.equal(quality.digits,15);
 assert.ok(quality.flags.includes('beaucoup de chiffres parasites'));
});
test('search preview centers a distant Arabic hit and preserves emoji code points', () => {
  const before = 'بداية ' + '😀'.repeat(40) + ' نص قبل '.repeat(30);
  const hit = 'مِفْتَاح';
  const source = before + hit + ' نص بعد '.repeat(30);
  const result = searchPages([{ page: 12, text: source }], 'مفتاح')[0];
  assert.ok(result.preview.includes(hit), 'the preview includes the matched source token');
  assert.ok(result.preview.startsWith('…'), 'the preview marks omitted leading context');
  assert.ok(result.preview.endsWith('…'), 'the preview marks omitted trailing context');
  assert.ok(Array.from(result.preview).length <= 180, 'preview stays within 180 code points');
  assert.equal(result.direction, 'rtl');
  assert.equal(source, before + hit + ' نص بعد '.repeat(30), 'preview generation never mutates source text');
});

test('search preview shifts context for a hit near the end of a long page', () => {
  const source = 'بداية '.repeat(45) + 'المفتاح ' + 'نهاية '.repeat(45);
  const result = searchPages([{ page: 13, text: source }], 'المفتاح')[0];
  assert.ok(result.preview.includes('المفتاح'));
  assert.ok(result.preview.startsWith('…'));
  assert.ok(result.preview.endsWith('…'));
  assert.ok(Array.from(result.preview).length <= 180);
});

test('search returns page previews, page numbering and RTL direction',()=>{assert.deepEqual(searchPages([{page:3,text:'هذا نص مهم'}],'مهم'),[{page:3,preview:'هذا نص مهم',direction:'rtl'}])});


test('Arabic search ignores tatweel, join controls and bidi formatting without changing source text',()=>{
 const source=String.fromCodePoint(0x200F)+'بِسْمِـ اللهُ'+String.fromCodePoint(0x200F);
 assert.equal(normalizeSearchText(source),'بسم الله');
 assert.deepEqual(searchPages([{page:9,text:source}],'بسم الله').map(result=>result.page),[9]);
 assert.equal(source,String.fromCodePoint(0x200F)+'بِسْمِـ اللهُ'+String.fromCodePoint(0x200F),'search normalization must not mutate the stored source');
});
test('search previews preserve RTL direction and never split a Unicode surrogate pair',()=>{
 const source='بسم الله '+ '😀'.repeat(200);
 const result=searchPages([{page:8,text:source}],'الله')[0];
 assert.equal(result.direction,'rtl');
 assert.equal([...result.preview].length,180);
 const lastCodeUnit=result.preview.charCodeAt(result.preview.length-1);
 assert.ok(lastCodeUnit<0xD800||lastCodeUnit>0xDBFF);
});

test('low OCR confidence is flagged for manual verification',()=>{const result=assessOCRQuality('هذا نص عربي طويل نسبيا للقراءة والتحقق',54);assert.equal(result.needsReview,true);assert.ok(result.flags.includes('confiance OCR basse'))});
test('empty PDF page extraction remains empty and does not invent text',()=>{assert.equal(extractPageText([]),'');assert.deepEqual(searchPages([{page:1,text:''}],'العربي'),[])});

test('batch OCR targets preserve page order and skip successful empty OCR and manual pages',()=>{
 const pages=[
  {status:'scanned',source:'pdf-text'},
  {status:'text',source:'pdf-text'},
  {status:'empty',source:'none'},
  {status:'empty',source:'ocr',lastOcrAttemptAt:'2026-12-01T16:00:00.000Z'},
  {status:'ocr',source:'ocr',ocrError:'worker failed',lastOcrAttemptAt:'2026-12-01T16:01:00.000Z'},
  {status:'error',source:'none'},
  {status:'empty',source:'manual'},
  {status:'pending',source:'none'}
 ];
 const before=JSON.stringify(pages);
 assert.deepEqual(getPdfOCRBatchTargets(pages),[1,3,5,6]);
 assert.equal(JSON.stringify(pages),before,'planning a batch must not mutate stored page records');
 assert.deepEqual(getPdfOCRBatchTargets(null),[]);
});
test('successful OCR with no recognized text records its attempt and is not automatically looped',()=>{
 const attemptedAt='2026-12-01T16:02:00.000Z';
 const page=mergeOCRPageResult({page:4,text:'',source:'none',status:'scanned'},{text:'',confidence:0,lastOcrAttemptAt:attemptedAt});
 assert.equal(page.status,'empty');
 assert.equal(page.source,'ocr');
 assert.equal(page.lastOcrAttemptAt,attemptedAt);
 assert.deepEqual(getPdfOCRBatchTargets([page]),[]);
});

test('OCR uncertainty list keeps only words below threshold and does not rewrite them',()=>{assert.deepEqual(extractUncertainWords([{text:'الحمد',confidence:90},{text:'؟',confidence:40},{text:'',confidence:10},{text:'unknown',confidence:null}]),[{text:'؟',confidence:40}]);assert.deepEqual(extractUncertainWords([{text:'abc',confidence:54},{text:'def',confidence:55}]),[{text:'abc',confidence:54}]);});

test('OCR uncertainty extraction preserves decimal confidence around the 55% boundary',()=>{
 const uncertain=extractUncertainWords([{text:'نص',confidence:54.6},{text:'كلمة',confidence:39.6},{text:'مقبول',confidence:55},{text:'أعلى',confidence:55.1}]);
 assert.deepEqual(uncertain,[{text:'نص',confidence:54.6},{text:'كلمة',confidence:39.6}]);
 const segments=highlightUncertainTokens('نص كلمة مقبول',uncertain);
 assert.deepEqual(segments.filter(s=>s.uncertain).map(s=>[s.text,s.confidence]),[['نص',54.6],['كلمة',39.6]]);
 assert.equal(segments.map(s=>s.text).join(''),'نص كلمة مقبول');
});

test('native text layer quality is assessed conservatively without altering extracted characters',()=>{const french='Texte natif extrait correctement de cette page et conservé.';const clean=classifyExtractedPage(french);assert.equal(clean.status,'text');assert.equal(clean.text,french);assert.equal(clean.quality.needsReview,false);const arabic='بسم الله الرحمن الرحيم الحمد لله رب العالمين';const ar=classifyExtractedPage(arabic);assert.equal(ar.status,'text');assert.equal(ar.direction,'rtl');assert.equal(ar.text,arabic);const short='Page 2';const weak=classifyExtractedPage(short);assert.equal(weak.status,'scanned');assert.equal(weak.source,'pdf-text');assert.equal(weak.text,short);assert.ok(weak.quality.flags.includes('couche texte courte'));const corrupt='\uFFFD PDF text \u0001 layer';const assessment=assessTextLayerQuality(corrupt);assert.ok(assessment.flags.includes('caractères de remplacement'));assert.ok(assessment.flags.includes('caractères de contrôle'));const numeric=classifyExtractedPage('1234567890 ١٢٣٤٥٦٧٨');assert.equal(numeric.status,'scanned');const empty=classifyExtractedPage('');assert.equal(empty.source,'none');assert.equal(empty.status,'scanned');assert.equal(empty.direction,'auto');});
test('RTL direction follows the dominant Arabic/Latin script and falls back for neutral or tied text',()=>{assert.equal(detectTextDirection('بسم الله الرحمن الرحيم'),'rtl');assert.equal(detectTextDirection('Bonjour, texte français'),'ltr');assert.equal(detectTextDirection('123 — ?'),'auto');assert.equal(detectTextDirection('ع a'),'auto');});

test('offline resource readiness is conservative and lists missing assets',()=>{const full={pdfjs:true,pdfWorker:true,tesseractApi:true,tesseractWorker:true,arabicData:true,frenchData:true,tesseractCore:true};assert.deepEqual(offlineResourceReport(full),{ready:true,missing:[]});assert.deepEqual(offlineResourceReport({pdfjs:true}),{ready:false,missing:['pdfWorker','tesseractApi','tesseractWorker','arabicData','frenchData','tesseractCore']});});
test('offline resource validation rejects cached error pages, empty files and wrong MIME types',async()=>{
 assert.equal(await isOfflineAssetResponseUsable(new Response('module',{status:200,headers:{'content-type':'application/javascript'}}),'https://cdn.example/module.mjs'),true);
 assert.equal(await isOfflineAssetResponseUsable(new Response('<html>CDN error</html>',{status:200,headers:{'content-type':'text/html'}}),'https://cdn.example/module.mjs'),false);
 assert.equal(await isOfflineAssetResponseUsable(new Response('',{status:200,headers:{'content-type':'application/javascript'}}),'https://cdn.example/module.js'),false);
 assert.equal(await isOfflineAssetResponseUsable(new Response('not js',{status:200,headers:{'content-type':'application/json'}}),'https://cdn.example/module.js'),false);
 assert.equal(await isOfflineAssetResponseUsable(new Response('wasm',{status:404,headers:{'content-type':'application/wasm'}}),'https://cdn.example/core.wasm'),false);
 assert.equal(await isOfflineAssetResponseUsable({ok:true,status:200,type:'opaque',headers:{get:()=>null},clone:()=>new Response('x')},'https://cdn.example/model.gz'),false);
 assert.equal(await isOfflineAssetResponseUsable(new Response(new Uint8Array([0x1f,0x8b,0x08,0x00]),{status:206,headers:{'content-type':'application/gzip','content-range':'bytes 0-3/100'}}),'https://tessdata.example/ara.traineddata.gz'),false,'partial OCR model responses must not be marked offline-ready');
});
test('offline script cache rejects CDN error bodies even when MIME claims JavaScript',async()=>{
 const jsonError=new Response('{"error":"not found"}',{status:200,headers:{'content-type':'application/javascript'}});
 const textError=new Response('Not Found',{status:200,headers:{'content-type':'text/plain'}});
 const htmlError=new Response('<html>Gateway error</html>',{status:200,headers:{'content-type':'application/javascript'}});
 const validScript=new Response('\uFEFF/*! bundled worker */\nexport const ready=true;',{status:200,headers:{'content-type':'application/javascript'}});
 assert.equal(await isOfflineAssetResponseUsable(jsonError,'https://cdn.example/worker.js'),false);
 assert.equal(await isOfflineAssetResponseUsable(textError,'https://cdn.example/worker.js'),false);
 assert.equal(await isOfflineAssetResponseUsable(htmlError,'https://cdn.example/worker.js'),false);
 assert.equal(await isOfflineAssetResponseUsable(validScript,'https://cdn.example/worker.js'),true);
});

test('offline asset header checks tolerate stream chunk boundaries and verify WASM magic',async()=>{
 const splitGzip=new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array([0x1f]));controller.enqueue(new Uint8Array([0x8b,0x08,0x00,0x01]));controller.close();}}),{status:200,headers:{'content-type':'application/gzip'}});
 assert.equal(await isOfflineAssetResponseUsable(splitGzip,'https://tessdata.example/ara.traineddata.gz'),true);
 const validWasm=new Response(new Uint8Array([0x00,0x61,0x73,0x6d,0x01,0x00,0x00,0x00]),{status:200,headers:{'content-type':'application/wasm'}});
 assert.equal(await isOfflineAssetResponseUsable(validWasm,'https://cdn.example/core.wasm'),true);
 const invalidWasm=new Response(new Uint8Array([0x00,0x00,0x00,0x00,0x01,0x00,0x00,0x00]),{status:200,headers:{'content-type':'application/wasm'}});
 assert.equal(await isOfflineAssetResponseUsable(invalidWasm,'https://cdn.example/core.wasm'),false);
 const shortWasm=new Response(new Uint8Array([0x00,0x61,0x73]),{status:200,headers:{'content-type':'application/wasm'}});
 assert.equal(await isOfflineAssetResponseUsable(shortWasm,'https://cdn.example/core.wasm'),false);
});
test('offline gzip model cache validation checks the gzip signature',async()=>{
 const url='https://tessdata.example/ara.traineddata.gz';
 assert.equal(await isOfflineAssetResponseUsable(new Response(new Uint8Array([0x1f,0x8b,0x08,0x00]),{status:200,headers:{'content-type':'application/gzip'}}),url),true);
 assert.equal(await isOfflineAssetResponseUsable(new Response(new Uint8Array([0x00,0x00,0x08]),{status:200,headers:{'content-type':'application/gzip'}}),url),false);
});


test('PDF.js worker receives a copy and cannot detach stored PDF bytes',()=>{const source=new Uint8Array([0,1,2,255]);const workerData=clonePdfBytesForWorker(source);assert.deepEqual(workerData,source);assert.notEqual(workerData.buffer,source.buffer);workerData[0]=9;assert.equal(source[0],0);assert.deepEqual(clonePdfBytesForWorker([1,2,3]),new Uint8Array([1,2,3]));});


test('reopened PDF summaries retain extraction errors, OCR errors, and uncertainty markers',()=>{
  const original={page:4,status:'error',source:'none',text:'',error:'Extraction failed',ocrError:'OCR unavailable',direction:'rtl',quality:{needsReview:true,flags:['confiance OCR basse']},uncertainWords:[{text:'نص',confidence:22}],lastOcrAttemptAt:'2026-11-29T18:00:00Z'};
  const summary=projectStoredPdfPage(original);
  assert.equal(summary.error,'Extraction failed');
  assert.equal(summary.ocrError,'OCR unavailable');
  assert.equal(summary.quality.needsReview,true);
  assert.deepEqual(summary.uncertainWords,original.uncertainWords);
  assert.notEqual(summary.uncertainWords,original.uncertainWords);
  assert.equal(summary.lastOcrAttemptAt,original.lastOcrAttemptAt);
  assert.equal(summary.text,'');
  assert.equal(summary.direction,'rtl');
});


test('reopened PDF projection exposes correction-review metadata and source snapshots',()=>{
 const stored={page:5,text:'New OCR',source:'ocr',status:'ocr',correction:'Correction manuelle',correctionBaseText:'Old OCR',correctionNeedsReview:true,correctionUpdatedAt:'2026-11-30T02:00:00Z',originalText:'Native PDF layer',originalSource:'pdf-text',originalStatus:'text',originalConfidence:null,originalDirection:'ltr'};
 const projected=projectStoredPdfPage(stored);
 for(const key of ['correction','correctionBaseText','correctionNeedsReview','correctionUpdatedAt','originalText','originalSource','originalStatus','originalDirection']) assert.equal(projected[key],stored[key]);
 assert.equal(projected.text,'New OCR');
});
test('corpus OCR refresh retains correction and marks stale base for manual review',()=>{
 const previous={text:'Old OCR',correction:'Human verified',correctionBaseText:'Old OCR',correctionUpdatedAt:'2026-11-30T02:00:00Z'};
 const changed=mergeCorpusCorrectionMetadata(previous,'Refreshed OCR');
 assert.equal(changed.correction,'Human verified');
 assert.equal(changed.correctionBaseText,'Old OCR');
 assert.equal(changed.correctionNeedsReview,true);
 assert.equal(changed.correctionUpdatedAt,previous.correctionUpdatedAt);
 const same=mergeCorpusCorrectionMetadata(previous,'Old OCR');
 assert.equal(same.correctionNeedsReview,false);
 assert.equal(mergeCorpusCorrectionMetadata({},'Any OCR').correction,null);
});
test('offline Tesseract core readiness requires a matching wrapper and WASM pair',()=>{
 const prefix='https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/';
 assert.equal(hasCachedTesseractCorePair([prefix+'tesseract-core-simd.wasm.js',prefix+'tesseract-core-simd.wasm'],prefix),true);
 assert.equal(hasCachedTesseractCorePair([prefix+'tesseract-core-simd.wasm.js',prefix+'tesseract-core.wasm'],prefix),false);
 assert.equal(hasCachedTesseractCorePair([prefix+'tesseract-core-simd.wasm.js'],prefix),false);
 assert.equal(hasCachedTesseractCorePair(['https://other.invalid/tesseract-core.wasm.js','https://other.invalid/tesseract-core.wasm'],prefix),false);
});
test('Tesseract core cache matching cannot accept a different patch version',()=>{
 const exact='https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/';
 const wrong='https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.10/';
 assert.equal(hasCachedTesseractCorePair([wrong+'tesseract-core-simd.wasm.js',wrong+'tesseract-core-simd.wasm'], 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'),false);
 assert.equal(hasCachedTesseractCorePair([exact+'tesseract-core-simd.wasm.js',exact+'tesseract-core-simd.wasm'], 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'),true);
});


test('uncertain-token highlighting preserves exact source and warns on ambiguous duplicates',()=>{
 const source='الحمدُ لله، merci !';
 const segments=highlightUncertainTokens(source,[{text:'الحمد',confidence:22},{text:'merci',confidence:48},{text:'لله',confidence:90},{text:'merci',confidence:null}]);
 assert.equal(segments.map(s=>s.text).join(''),source);
 assert.deepEqual(segments.filter(s=>s.uncertain).map(s=>[s.text,s.confidence]),[['الحمدُ',22],['merci',48]]);
 assert.equal(segments.some(s=>s.text==='لله'&&s.uncertain),false);
 assert.deepEqual(segments.filter(s=>s.text==='merci'&&s.uncertain).map(s=>s.confidence),[48]);
});

test('duplicate source words align exactly and warn all occurrences when counts are ambiguous',()=>{
 const source='word word';
 const segments=highlightUncertainTokens(source,[{text:'word',confidence:20},{text:'word',confidence:90}]);
 assert.deepEqual(segments.filter(s=>s.uncertain).map(s=>s.text),['word']);
 assert.equal(segments.map(s=>s.text).join(''),source);
 const ambiguous=highlightUncertainTokens(source,[{text:'word',confidence:20}]);
 assert.deepEqual(ambiguous.filter(s=>s.uncertain).map(s=>[s.text,s.confidence]),[['word',20],['word',20]]);
});

test('uncertain-token matching is punctuation and diacritic tolerant but does not change text',()=>{
 const source='بِسْمِ اللهِ. Français—test';
 const segments=highlightUncertainTokens(source,[{text:'بسم',confidence:40},{text:'français',confidence:50}]);
 assert.equal(segments.map(s=>s.text).join(''),source);
 assert.deepEqual(segments.filter(s=>s.uncertain).map(s=>s.text),['بِسْمِ','Français']);
});

test('Barhout offline index preserves the native Turkish PDF text layer page by page',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const pages=index.filter(entry=>entry.book==='barhout').sort((a,b)=>a.page-b.page);
 assert.equal(pages.length,34);
 assert.deepEqual(pages.map(entry=>entry.page),Array.from({length:34},(_,i)=>i+1));
 assert.equal(pages[0].text,'CELCELUTIYE DUASI\nislamiyet.mobi');
 assert.equal(pages[0].extraction,'manual-cover-transcription');
 assert.equal(pages[0].language,'tr-Latn');
 assert.equal(pages[0].direction,'ltr');
 assert.equal(pages.filter(entry=>entry.extraction==='pdf-text-layer').length,33);
 assert.ok(pages.slice(1).every(entry=>entry.language==='tr-Latn'&&entry.direction==='ltr'&&entry.confidence===null&&entry.text.trim().length>0));
 assert.ok(pages.slice(1).every(entry=>entry.source.includes('PDF native')));
 assert.ok(pages.slice(1).reduce((total,entry)=>total+entry.text.length,0)>10000);
});

test('search removes Latin diacritics and normalizes Turkish dotted/dotless I without altering source',()=>{
 assert.equal(normalizeSearchText('İmamı Ali Şükür'), 'imami ali sukur');
 assert.deepEqual(searchPages([{page:2,text:'İmamı Ali Kerreme Allâhu Vechenin'}],'imami ali').map(result=>result.page),[2]);
 assert.equal(normalizeSearchText('ى ة'),'ي ه');
});

test('OCR quality accepts French/Latin pages from the bilingual Arabic-French OCR engine',()=>{
 const french='Cette transcription française contient un texte complet et lisible pour vérifier la qualité.';
 const fr=assessOCRQuality(french,88);
 assert.equal(fr.needsReview,false);
 assert.ok(fr.latin>fr.arabic);
 assert.ok(!fr.flags.includes('peu de caractères arabes'));
});
test('OCR quality accepts Turkish/Latin native or OCR text without Arabic false warning',()=>{
 const turkish='İmamı Ali Kerreme Allâhu Vechenin hayatı ve sözleri';
 const tr=assessOCRQuality(turkish,82);
 assert.equal(tr.needsReview,false);
 assert.ok(tr.latin>0);
});
test('OCR quality handles mixed Arabic and French and still flags noisy pages',()=>{
 const mixed=assessOCRQuality('بسم الله الرحمن الرحيم — Texte français lisible',86);
 assert.equal(mixed.needsReview,false);
 const noisy=assessOCRQuality('%%%%%% ١٢٣٤٥٦٧٨ !!!! \uFFFD',null);
 assert.equal(noisy.needsReview,true);
 assert.ok(noisy.flags.includes('caractères de remplacement'));
});

test('line breaks are whitespace, not corrupted control characters in quality flags',()=>{
 const extracted='Texte PDF avec une ligne\nsuivante et un contenu français complet.';
 const native=assessTextLayerQuality(extracted);
 assert.equal(native.flags.includes('caractères de contrôle'),false);
 const ocr=assessOCRQuality(extracted,90);
 assert.equal(ocr.flags.includes('caractères de contrôle'),false);
});


test('OCR merge retains manual correction and flags changed base without rewriting original PDF layer',()=>{
 const previous={page:2,text:'Original layer text',source:'pdf-text',status:'text',direction:'ltr',confidence:null,correction:'Correction manuelle exacte',correctionBaseText:'Original layer text',correctionUpdatedAt:'2026-11-30T00:00:00Z',originalText:'Native PDF text',originalSource:'pdf-text',originalStatus:'text',originalDirection:'ltr'};
 const result=mergeOCRPageResult(previous,{text:'New OCR text',confidence:70,uncertainWords:[{text:'New',confidence:40}]});
 assert.equal(result.text,'New OCR text');
 assert.equal(result.source,'ocr');
 assert.equal(result.correction,'Correction manuelle exacte');
 assert.equal(result.correctionBaseText,'Original layer text');
 assert.equal(result.correctionNeedsReview,true);
 assert.equal(result.correctionUpdatedAt,previous.correctionUpdatedAt);
 assert.equal(result.originalText,'Native PDF text');
 assert.equal(result.originalSource,'pdf-text');
 assert.deepEqual(result.uncertainWords,[{text:'New',confidence:40}]);
});
test('OCR merge clears stale-review state when new OCR matches correction base',()=>{
 const result=mergeOCRPageResult({text:'Source',source:'manual',correction:'Correction',correctionBaseText:'New OCR',originalText:'PDF layer'}, {text:'New OCR',confidence:88});
 assert.equal(result.correction,'Correction');
 assert.equal(result.correctionNeedsReview,false);
 assert.equal(result.originalText,'PDF layer');
});
test('search uses saved manual correction when present',()=>{
 const pages=[{page:4,text:'OCR source',correction:'Transcription corrigée'}];
 assert.deepEqual(searchPages(pages,'corrigée'),[{page:4,preview:'Transcription corrigée',direction:'ltr'}]);
 assert.deepEqual(searchPages(pages,'source'),[]);
});

test('backup import prefers incoming correction and keeps its base/timestamp',()=>{
 const local={text:'Old OCR',correction:'Local correction',correctionBaseText:'Old OCR',correctionUpdatedAt:'2026-11-30T01:00:00Z'};
 const backup={text:'Refreshed OCR',correction:'Imported verified text',correctionBaseText:'Refreshed OCR',correctionUpdatedAt:'2026-11-30T02:00:00Z'};
 const merged=mergeCorpusCorrectionMetadata(local,'Refreshed OCR',backup);
 assert.equal(merged.correction,'Imported verified text');
 assert.equal(merged.correctionBaseText,'Refreshed OCR');
 assert.equal(merged.correctionUpdatedAt,backup.correctionUpdatedAt);
 assert.equal(merged.correctionNeedsReview,false);
});

test('OCR backup without a correction does not erase an existing local correction',()=>{
 const local={text:'Old OCR',correction:'Human verified',correctionBaseText:'Old OCR',correctionUpdatedAt:'2026-11-30T01:00:00Z'};
 const incoming={text:'New OCR',correction:null};
 const merged=mergeCorpusCorrectionMetadata(local,'New OCR',incoming);
 assert.equal(merged.correction,'Human verified');
 assert.equal(merged.correctionBaseText,'Old OCR');
 assert.equal(merged.correctionUpdatedAt,local.correctionUpdatedAt);
 assert.equal(merged.correctionNeedsReview,true);
});

test('empty or malformed incoming backup correction cannot replace a saved manual correction',()=>{
 const local={text:'Old OCR',correction:'Human verified',correctionBaseText:'Old OCR',correctionUpdatedAt:'2026-11-30T01:00:00Z'};
 for(const incoming of [{correction:''},{correction:'   '},{correction:null},{correction:42},{correction:{text:'not a string'}}]){
  const merged=mergeCorpusCorrectionMetadata(local,'New OCR',incoming);
  assert.equal(merged.correction,'Human verified');
  assert.equal(merged.correctionBaseText,'Old OCR');
  assert.equal(merged.correctionUpdatedAt,local.correctionUpdatedAt);
  assert.equal(merged.correctionNeedsReview,true);
 }
});

test('incoming correction accepts only a non-empty string and sanitizes invalid metadata',()=>{
 const local={correction:{invalid:true},correctionBaseText:{invalid:true},correctionUpdatedAt:123};
 const incoming={text:'OCR backup text',correction:'  Verified text  ',correctionBaseText:42,correctionUpdatedAt:123};
 const merged=mergeCorpusCorrectionMetadata(local,'OCR backup text',incoming);
 assert.equal(merged.correction,'  Verified text  ');
 assert.equal(merged.correctionBaseText,'OCR backup text');
 assert.equal(merged.correctionUpdatedAt,null);
 assert.equal(merged.correctionNeedsReview,false);
 assert.equal(mergeCorpusCorrectionMetadata({},'OCR', {correction:{invalid:true}}).correction,null);
});


test('PDF page number validation is strict, 1-based, and bounded',()=>{
 assert.equal(isValidPdfPageNumber(1,1),true);
 assert.equal(isValidPdfPageNumber(66,66),true);
 assert.equal(isValidPdfPageNumber(67,66),false);
 assert.equal(isValidPdfPageNumber(0,66),false);
 assert.equal(isValidPdfPageNumber(-1,66),false);
 assert.equal(isValidPdfPageNumber(1.5,66),false);
 assert.equal(isValidPdfPageNumber('1',66),false);
 assert.equal(isValidPdfPageNumber(1,0),false);
 assert.equal(isValidPdfPageNumber(1,NaN),false);
});

test('corpus backup page keys strictly validate book names and page bounds',()=>{
 assert.deepEqual(parseCorpusOCRKey('bourda-87'),{book:'bourda',page:87});
 assert.deepEqual(parseCorpusOCRKey('idrissiya-66'),{book:'idrissiya',page:66});
 assert.deepEqual(parseCorpusOCRKey('barhout-34'),{book:'barhout',page:34});
 for(const key of ['bourda-0','bourda-88','idrissiya-67','barhout-35','barhout-01','bourda-1-extra','unknown-1','__proto__-1',null,12]) assert.equal(parseCorpusOCRKey(key),null);
 assert.equal(isValidCorpusOCRTarget('bourda',1),true);
 assert.equal(isValidCorpusOCRTarget('barhout',35),false);
 assert.equal(isValidCorpusOCRTarget('bourda','1'),false);
});

test('OCR backup map accepts only valid page keys and bounded plain records',()=>{
 const backup=JSON.parse('{"bourda-2":{"text":"Arabic OCR","confidence":88,"correction":"Verified","correctionBaseText":"Arabic OCR","correctionUpdatedAt":"2026-11-30T01:00:00Z","uncertainWords":[{"text":"نص","confidence":33}],"quality":{"needsReview":true,"flags":["low confidence"],"letterRatio":0.8},"extra":"discard"},"bourda-88":{"text":"outside corpus"},"barhout-1":{"text":{},"confidence":150},"idrissiya-32":{"text":"Recovered page"},"__proto__":{"text":"unsafe"}}');
 const sanitized=sanitizeCorpusOCRMap(backup);
 assert.deepEqual(Object.keys(sanitized),['bourda-2','idrissiya-32']);
 assert.equal(sanitized['bourda-2'].correction,'Verified');
 assert.equal(sanitized['bourda-2'].correctionNeedsReview,false);
 assert.equal(sanitized['bourda-2'].confidence,88);
 assert.deepEqual(sanitized['bourda-2'].uncertainWords,[{text:'نص',confidence:33}]);
 assert.deepEqual(sanitized['bourda-2'].quality.flags,['low confidence']);
 assert.equal('extra' in sanitized['bourda-2'],false);
 assert.deepEqual(sanitizeCorpusOCRMap([]),{});
 assert.equal(sanitizeCorpusOCRMap({'bourda-1':{text:'x'.repeat(120001)}})['bourda-1'],undefined);
});

test('correction backup map keeps only valid keys and string values including explicit empty text',()=>{
 const input=JSON.parse('{"bourda-1":"Correction","barhout-34":"","idrissiya-67":"invalid page","bourda-2":12,"idrissiya-3":"valid"}');
 assert.deepEqual(sanitizeCorpusCorrectionMap(input),{'bourda-1':'Correction','barhout-34':'','idrissiya-3':'valid'});
 assert.deepEqual(sanitizeCorpusCorrectionMap(null),{});
});


test('Idrissiyya page 32 OCR candidate is marked unverified and carries uncertainty metadata',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page=index.find(x=>x.book==='idrissiya'&&x.page===32);
 assert.ok(page);
 assert.ok(page.text.length>700);
 assert.equal(page.confidence,79.9);
 assert.equal(page.language,'ara');
 assert.equal(page.quality.needsReview,true);
 assert.ok(page.source.includes('non vérifié'));
 assert.equal(page.uncertainWords.length,15);
 assert.ok(page.uncertainWords.every(w=>w.confidence<40));
 assert.equal(page.manualCorrection,undefined);
});

test('Idrissiyya pages 33-34 are new unverified OCR candidates with uncertainty markers',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page33=index.find(x=>x.book==='idrissiya'&&x.page===33);
 const page34=index.find(x=>x.book==='idrissiya'&&x.page===34);
 assert.ok(page33&&page34);
 assert.ok(page33.text.length>800);
 assert.ok(page34.text.length>800);
 assert.equal(page33.confidence,79.4);
 assert.equal(page34.confidence,78.0);
 for(const page of [page33,page34]){
  assert.equal(page.language,'ara');
  assert.equal(page.quality.needsReview,true);
  assert.ok(page.source.includes('non vérifié'));
  assert.ok(page.uncertainWords.length>20);
  assert.ok(page.uncertainWords.every(w=>w.confidence<55));
  assert.equal(page.correction,undefined);
 }
 assert.equal(page33.uncertainWords.length,28);
 assert.equal(page34.uncertainWords.length,34);
 assert.equal(page33.quality.flags[1],'28 mots sous 55% de confiance');
 assert.equal(page34.quality.flags[1],'34 mots sous 55% de confiance');
 for(const page of [page33,page34]){const segments=highlightUncertainTokens(page.text,page.uncertainWords);assert.equal(segments.map(s=>s.text).join(''),page.text);assert.ok(segments.some(s=>s.uncertain),'uncertain tokens should be highlighted when occurrence counts align');}
});

test('Idrissiyya pages 35-36 are unverified OCR candidates with page confidence metadata',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page35=index.find(x=>x.book==='idrissiya'&&x.page===35);
 const page36=index.find(x=>x.book==='idrissiya'&&x.page===36);
 assert.ok(page35&&page36);
 assert.ok(page35.text.length>800);
 assert.ok(page36.text.length>800);
 assert.equal(page35.confidence,76.2);
 assert.equal(page36.confidence,77.7);
 for(const page of [page35,page36]){
  assert.equal(page.language,'ara');
  assert.equal(page.quality.needsReview,true);
  assert.ok(page.source.includes('non vérifié'));
  assert.ok(page.uncertainWords.length>20);
  assert.ok(page.uncertainWords.every(w=>w.confidence<55));
  assert.equal(page.correction,undefined);
  const segments=highlightUncertainTokens(page.text,page.uncertainWords);
  assert.equal(segments.map(s=>s.text).join(''),page.text);
  assert.ok(segments.some(s=>s.uncertain));
 }
 assert.equal(page35.uncertainWords.length,37);
 assert.equal(page36.uncertainWords.length,33);
 assert.equal(page35.quality.flags[1],'37 mots sous 55% de confiance');
 assert.equal(page36.quality.flags[1],'33 mots sous 55% de confiance');
});

test('Idrissiyya pages 37-38 add unverified OCR with source metadata and uncertainty flags',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page37=index.find(x=>x.book==='idrissiya'&&x.page===37);
 const page38=index.find(x=>x.book==='idrissiya'&&x.page===38);
 assert.ok(page37&&page38);
 assert.ok(page37.text.length>900);
 assert.ok(page38.text.length>900);
 assert.equal(page37.confidence,86.1);
 assert.equal(page38.confidence,86.3);
 assert.ok(page37.source.includes('180 DPI, PSM 6'));
 assert.ok(page38.source.includes('180 DPI, PSM 4'));
 for(const page of [page37,page38]){
  assert.equal(page.language,'ara');
  assert.equal(page.quality.needsReview,true);
  assert.ok(page.source.includes('non vérifié'));
  assert.ok(page.uncertainWords.length>10);
  assert.ok(page.uncertainWords.every(w=>w.confidence<55));
  assert.equal(page.correction,undefined);
  const segments=highlightUncertainTokens(page.text,page.uncertainWords);
  assert.equal(segments.map(s=>s.text).join(''),page.text);
  assert.ok(segments.some(s=>s.uncertain),'uncertain tokens should be highlighted when source-token alignment is reliable');
 }
 assert.equal(page37.uncertainWords.length,20);
 assert.equal(page38.uncertainWords.length,17);
 assert.equal(page37.quality.flags[1],'20 mots sous 55% de confiance');
 assert.equal(page38.quality.flags[1],'17 mots sous 55% de confiance');
 assert.equal(page37.quality.flags[2],'7 mots sous 40% (surlignés)');
 assert.equal(page38.quality.flags[2],'7 mots sous 40% (surlignés)');
});

test('OCR canvas scale preserves preferred 2x for ordinary pages and caps oversized dimensions at 1800px',()=>{
 assert.equal(computeOcrRenderScale(612,792),2);
 assert.equal(computeOcrRenderScale(900,600,2,1800),2);
 assert.equal(computeOcrRenderScale(1000,3000,2,1800),0.6);
 assert.equal(Math.max(1000,3000)*computeOcrRenderScale(1000,3000,2,1800),1800);
 assert.equal(computeOcrRenderScale(4000,2500,2,1800),0.45);
});
test('OCR render scale rejects invalid dimensions and limits',()=>{
 for(const args of [[0,800],[800,-1],[NaN,800],[800,Infinity],[800,600,0],[800,600,2,0]]) assert.throws(()=>computeOcrRenderScale(...args),RangeError);
});

test('Idrissiyya pages 39-40 OCR candidates remain unverified with crop provenance and exact uncertainty counts',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page39=index.find(x=>x.book==='idrissiya'&&x.page===39);
 const page40=index.find(x=>x.book==='idrissiya'&&x.page===40);
 assert.ok(page39&&page40);
 assert.ok(page39.text.length>1200);
 assert.ok(page40.text.length>1300);
 assert.equal(page39.confidence,72.9);
 assert.equal(page40.confidence,86.9);
 for(const page of [page39,page40]){
  assert.equal(page.language,'ara');
  assert.equal(page.quality.needsReview,true);
  assert.ok(page.source.includes('non vérifié'));
  assert.ok(page.source.includes('recadrage sans en-tête'));
  assert.ok(page.quality.flags.includes('En-tête exclu du recadrage OCR; comparer à l’image'));
  assert.ok(page.uncertainWords.length>0);
  assert.ok(page.uncertainWords.every(w=>w.confidence<55));
  assert.equal(page.correction,undefined);
  const segments=highlightUncertainTokens(page.text,page.uncertainWords);
  assert.equal(segments.map(s=>s.text).join(''),page.text);
  assert.ok(segments.some(s=>s.uncertain));
 }
 assert.equal(page39.uncertainWords.length,64);
 assert.equal(page40.uncertainWords.length,14);
 assert.equal(page39.quality.lowConfidence40,33);
 assert.equal(page40.quality.lowConfidence40,7);
 assert.equal(page39.quality.flags[2],'64 mots sous 55% de confiance');
 assert.equal(page39.quality.flags[3],'33 mots sous 40% (surlignés)');
 assert.equal(page40.quality.flags[2],'14 mots sous 55% de confiance');
});

test('Idrissiyya page 41 raw OCR highlights uncertainty; page 42 remains an unverified candidate',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page41=index.find(x=>x.book==='idrissiya'&&x.page===41);
 const page42=index.find(x=>x.book==='idrissiya'&&x.page===42);
 assert.ok(page41&&page42);
 assert.ok(page41.text.length>1200);
 assert.equal(page41.confidence,72.3);
 assert.equal(page41.language,'ara');
 assert.equal(page41.direction,'rtl');
 assert.equal(page41.verificationStatus,'non vérifié');
 assert.equal(page41.quality.needsReview,true);
 assert.equal(page41.quality.lowConfidence55,59);
 assert.equal(page41.quality.lowConfidence40,32);
 assert.equal(page41.uncertainWords.length,59);
 assert.ok(page41.source.includes('non vérifié'));
 assert.equal(page41.correction,undefined);
 const page41Segments=highlightUncertainTokens(page41.text,page41.uncertainWords);
 assert.equal(page41Segments.map(s=>s.text).join(''),page41.text);
 assert.ok(page41Segments.some(s=>s.uncertain));
 assert.ok(page42.text.length>1200);
 assert.equal(page42.confidence,87.7);
 assert.equal(page42.language,'ara');
 assert.equal(page42.quality.needsReview,true);
 assert.equal(page42.quality.lowConfidence55,10);
 assert.equal(page42.quality.lowConfidence40,7);
 assert.ok(page42.source.includes('non vérifié'));
 assert.equal(page42.uncertainWords.length,10);
 assert.ok(page42.uncertainWords.every(w=>w.confidence<55));
 assert.equal(page42.correction,undefined);
 const segments=highlightUncertainTokens(page42.text,page42.uncertainWords);
 assert.equal(segments.map(s=>s.text).join(''),page42.text);
 assert.ok(segments.some(s=>s.uncertain));
});


test('Idrissiyya pages 43-46 remain raw OCR candidates with uncertainty and source metadata',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const pages=[43,44,45,46].map(page=>index.find(x=>x.book==='idrissiya'&&x.page===page));
 assert.ok(pages.every(Boolean));
 assert.deepEqual(pages.map(p=>p.confidence),[84.2,85.7,81.9,86.6]);
 assert.deepEqual(pages.map(p=>p.quality.lowConfidence55),[22,16,29,14]);
 assert.deepEqual(pages.map(p=>p.quality.lowConfidence40),[7,15,23,10]);
 for(const page of pages){
  assert.ok(page.text.length>1000);assert.equal(page.language,'ara');assert.equal(page.quality.needsReview,true);
  assert.ok(page.source.includes('180 DPI'));assert.ok(page.source.includes('PSM 6'));assert.ok(page.source.includes('seuil Otsu'));assert.ok(page.source.includes('non vérifié'));
  assert.ok(page.quality.flags.includes('OCR incomplet possible; comparer à l’image'));
  assert.equal(page.uncertainWords.length,page.quality.lowConfidence55);assert.ok(page.uncertainWords.every(w=>w.confidence<55));
  assert.equal(page.correction,undefined);
  const segments=highlightUncertainTokens(page.text,page.uncertainWords);
  assert.equal(segments.map(s=>s.text).join(''),page.text);assert.ok(segments.some(s=>s.uncertain));
 }
 assert.ok(pages[1].quality.flags.includes('En-tête inclus dans OCR; comparer à l’image'));
 assert.ok(pages[2].quality.flags.includes('OCR faible; vérifier intégralement avant citation'));
});


test('Idrissiyya pages 47-48 add raw OCR candidates with documented crop methods and uncertainty',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const pages=[47,48].map(page=>index.find(x=>x.book==='idrissiya'&&x.page===page));
 assert.ok(pages.every(Boolean));
 assert.deepEqual(pages.map(p=>p.confidence),[86,87.3]);
 assert.deepEqual(pages.map(p=>p.quality.wordCount),[221,205]);
 assert.deepEqual(pages.map(p=>p.quality.lowConfidence55),[11,9]);
 assert.deepEqual(pages.map(p=>p.quality.lowConfidence40),[6,4]);
 assert.deepEqual(pages.map(p=>p.uncertainWords.length),[11,9]);
 assert.deepEqual(pages.map(p=>p.quality.medianConfidence),[92,92]);
 for(const page of pages){
  assert.ok(page.text.length>1000);
  assert.equal(page.language,'ara');
  assert.equal(page.direction,'rtl');
  assert.equal(page.quality.needsReview,true);
  assert.ok(page.source.includes('180 DPI'));
  assert.ok(page.source.includes('non vérifié'));
  assert.ok(page.source.includes('recadrage'));
  assert.ok(page.quality.flags.includes('OCR automatique non vérifié'));
  assert.ok(page.quality.flags.includes('OCR incomplet possible; comparer à l’image'));
  assert.ok(page.quality.flags.includes('En-tête exclu du recadrage OCR; comparer à l’image'));
  assert.ok(page.uncertainWords.every(w=>w.confidence<55));
  assert.equal(page.correction,undefined);
  const segments=highlightUncertainTokens(page.text,page.uncertainWords);
  assert.equal(segments.map(s=>s.text).join(''),page.text);
  assert.ok(segments.some(s=>s.uncertain));
 }
 assert.ok(pages[0].source.includes('PSM 4'));
 assert.ok(pages[0].source.includes('seuil Otsu'));
 assert.ok(pages[1].source.includes('PSM 6'));
 assert.ok(pages[1].source.includes('adaptatif Gaussian 35/11'));
});

test('Idrissiyya page 49 OCR candidate keeps raw text, provenance, and uncertainty flags',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page=index.find(x=>x.book==='idrissiya'&&x.page===49);
 assert.ok(page);
 assert.ok(page.text.length>1200);
 assert.equal(page.confidence,87.2);
 assert.equal(page.quality.medianConfidence,92);
 assert.equal(page.quality.wordCount,238);
 assert.equal(page.quality.lowConfidence55,12);
 assert.equal(page.quality.lowConfidence40,9);
 assert.equal(page.uncertainWords.length,12);
 assert.equal(page.language,'ara');
 assert.equal(page.direction,'rtl');
 assert.equal(page.quality.needsReview,true);
 assert.ok(page.source.includes('Tesseract 5.5.0'));
 assert.ok(page.source.includes('180 DPI'));
 assert.ok(page.source.includes('PSM 6'));
 assert.ok(page.source.includes('adaptatif Gaussian 35/11'));
 assert.ok(page.source.includes('recadrage 6% haut'));
 assert.ok(page.source.includes('non vérifié'));
 assert.ok(page.quality.flags.includes('OCR automatique non vérifié'));
 assert.ok(page.quality.flags.includes('OCR incomplet possible; comparer à l’image'));
 assert.ok(page.quality.flags.includes('En-tête exclu du recadrage OCR; comparer à l’image'));
 assert.ok(page.uncertainWords.every(w=>w.confidence<55));
 assert.equal(page.correction,undefined);
 const segments=highlightUncertainTokens(page.text,page.uncertainWords);
 assert.equal(segments.map(s=>s.text).join(''),page.text);
 assert.ok(segments.some(s=>s.uncertain));
});
test('Idrissiyya page 50 adds an unverified adaptive-threshold OCR candidate with exact uncertainty markers',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page=index.find(x=>x.book==='idrissiya'&&x.page===50);
 assert.ok(page);
 assert.ok(page.text.length>900);
 assert.equal(page.confidence,87.8);
 assert.equal(page.quality.medianConfidence,92);
 assert.equal(page.quality.wordCount,173);
 assert.equal(page.quality.lowConfidence55,8);
 assert.equal(page.quality.lowConfidence40,7);
 assert.equal(page.uncertainWords.length,8);
 assert.equal(page.language,'ara');
 assert.equal(page.direction,'rtl');
 assert.equal(page.quality.needsReview,true);
 assert.ok(page.source.includes('Tesseract 5.5.0'));
 assert.ok(page.source.includes('180 DPI'));
 assert.ok(page.source.includes('PSM 6'));
 assert.ok(page.source.includes('adaptatif Gaussian 35/11'));
 assert.ok(page.source.includes('recadrage 6% haut'));
 assert.ok(page.source.includes('non vérifié'));
 assert.ok(page.quality.flags.includes('OCR automatique non vérifié'));
 assert.ok(page.quality.flags.includes('OCR incomplet possible; comparer à l’image'));
 assert.ok(page.quality.flags.includes('En-tête exclu du recadrage OCR; comparer à l’image'));
 assert.ok(page.uncertainWords.every(w=>w.confidence<55));
 assert.equal(page.correction,undefined);
 const segments=highlightUncertainTokens(page.text,page.uncertainWords);
 assert.equal(segments.map(s=>s.text).join(''),page.text);
 assert.ok(segments.some(s=>s.uncertain));
});

test('Idrissiyya page 51 adds a raw unverified Otsu OCR candidate with RTL and exact uncertainty metadata',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/ocr-index.json',import.meta.url),'utf8'));
 const page=index.find(x=>x.book==='idrissiya'&&x.page===51);
 assert.ok(page);
 assert.ok(page.text.length>1200);
 assert.equal(page.confidence,86.7);
 assert.equal(page.quality.medianConfidence,92);
 assert.equal(page.quality.wordCount,246);
 assert.equal(page.quality.lowConfidence55,15);
 assert.equal(page.quality.lowConfidence40,7);
 assert.equal(page.uncertainWords.length,15);
 assert.equal(page.language,'ara');
 assert.equal(page.direction,'rtl');
 assert.equal(page.quality.needsReview,true);
 assert.ok(page.source.includes('Tesseract 5.5.0'));
 assert.ok(page.source.includes('180 DPI'));
 assert.ok(page.source.includes('PSM 6'));
 assert.ok(page.source.includes('seuil Otsu'));
 assert.ok(page.source.includes('recadrage 6,5% haut'));
 assert.ok(page.source.includes('non vérifié'));
 assert.ok(page.quality.flags.includes('OCR automatique non vérifié'));
 assert.ok(page.quality.flags.includes('OCR incomplet possible; comparer à l’image'));
 assert.ok(page.quality.flags.includes('En-tête exclu du recadrage OCR; comparer à l’image'));
 assert.ok(page.uncertainWords.every(w=>w.confidence<55));
 assert.equal(page.correction,undefined);
 const segments=highlightUncertainTokens(page.text,page.uncertainWords);
 assert.equal(segments.map(s=>s.text).join(''),page.text);
 assert.ok(segments.some(s=>s.uncertain));
});

test('page checkpoint merge protects manual corrections and successful OCR from stale extraction', () => {
 const manual={page:2,text:'Correction',source:'manual',status:'text',correction:'Correction',correctionBaseText:'Old OCR'};
 const stale={page:2,text:'Native text',source:'pdf-text',status:'text'};
 assert.deepEqual(mergePdfPageCheckpoint(manual,stale),manual);
 const ocr={page:2,text:'Fresh OCR',source:'ocr',status:'ocr',confidence:80,direction:'rtl',quality:{needsReview:false},uncertainWords:[]};
 const merged=mergePdfPageCheckpoint(manual,ocr);
 assert.equal(merged.text,'Fresh OCR');
 assert.equal(merged.correction,'Correction');
 assert.equal(merged.correctionNeedsReview,true);
});

test('multi-term search preview centers on the first term when matches are separated',()=>{
 const source='بداية '.repeat(40)+'alpha'+' وسط '.repeat(45)+'beta'+' نهاية '.repeat(40);
 const result=searchPages([{page:7,text:source}],'alpha beta')[0];
 assert.ok(result,'page containing all query terms should be returned');
 assert.ok(result.preview.includes('alpha'),'preview should center around first query term even when terms are non-adjacent');
 assert.ok(result.preview.startsWith('…'),'preview should mark omitted leading text');
 assert.equal(result.direction,'rtl');
});


test('shared OCR task queue serializes worker jobs in FIFO order and recovers after a rejection', async () => {
  const enqueue = createSerialTaskQueue();
  const events = [];
  let active = 0;
  let maxActive = 0;
  const task = (name, shouldFail = false) => enqueue(async () => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    events.push(name + ':start');
    await Promise.resolve();
    events.push(name + ':end');
    active -= 1;
    if (shouldFail) throw new Error(name + ' failed');
    return name;
  });
  const results = await Promise.allSettled([
    task('first'),
    task('second'),
    task('failure', true),
    task('after-failure')
  ]);
  assert.equal(maxActive, 1, 'only one task may use the shared worker at a time');
  assert.deepEqual(events, [
    'first:start', 'first:end',
    'second:start', 'second:end',
    'failure:start', 'failure:end',
    'after-failure:start', 'after-failure:end'
  ]);
  assert.deepEqual(results.map(result => result.status), ['fulfilled', 'fulfilled', 'rejected', 'fulfilled']);
  assert.equal(results[0].value, 'first');
  assert.equal(results[1].value, 'second');
  assert.match(results[2].reason.message, /failure failed/);
  assert.equal(results[3].value, 'after-failure');
});

test('shared OCR task queue rejects non-function tasks without changing subsequent queue behavior', async () => {
  const enqueue = createSerialTaskQueue();
  assert.throws(() => enqueue(null), TypeError);
  assert.equal(await enqueue(() => 'ready'), 'ready');
});


test('shared OCR task queue reports the queued position and then the actual start transition', async () => {
  const enqueue = createSerialTaskQueue();
  const events = [];
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const first = enqueue(async () => {
    events.push('first:task');
    await firstGate;
    return 'first';
  }, {
    onStart: ({ position }) => events.push(`first:start:${position}`)
  });
  const second = enqueue(async () => {
    events.push('second:task');
    return 'second';
  }, {
    onQueued: ({ position }) => events.push(`second:queued:${position}`),
    onStart: ({ position }) => events.push(`second:start:${position}`)
  });

  assert.deepEqual(events, ['first:start:1', 'second:queued:2']);
  await Promise.resolve();
  assert.deepEqual(events, ['first:start:1', 'second:queued:2', 'first:task']);
  releaseFirst();
  assert.deepEqual(await Promise.all([first, second]), ['first', 'second']);
  assert.deepEqual(events, [
    'first:start:1',
    'second:queued:2',
    'first:task',
    'second:start:1',
    'second:task'
  ]);
});


test('progress listener failures never interrupt PDF/OCR work', async () => {
  assert.equal(notifyProgressSafely(() => { throw new Error('detached UI'); }, {}), false);
  const updates = [];
  assert.equal(notifyProgressSafely(update => updates.push(update), { status: 'ready', progress: 1 }), true);
  assert.deepEqual(updates, [{ status: 'ready', progress: 1 }]);

  // Async UI handlers are not awaited by the reader; their rejection must still be consumed.
  assert.equal(notifyProgressSafely(() => Promise.reject(new Error('async UI failure')), {}), true);
  await new Promise(resolve => setImmediate(resolve));

  const enqueue = createSerialTaskQueue();
  const result = await enqueue(async () => {
    notifyProgressSafely(() => { throw new Error('screen closed'); }, { status: 'OCR' });
    return 'document-work-completed';
  });
  assert.equal(result, 'document-work-completed');
});

test('all reader progress object updates use the failure-isolated notifier', async () => {
  const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
  assert.equal((reader.match(/\bonProgress\s*\(\s*\{/g) || []).length, 0);
  assert.match(reader, /notifyProgressSafely/);
});


test('PDF.js page cleanup failures are contained and do not replace extraction errors', () => {
  let calls = 0;
  assert.equal(cleanupPdfPageSafely({ cleanup() { calls++; return true; } }), true);
  assert.equal(cleanupPdfPageSafely({ cleanup() { return false; } }), false);
  assert.equal(cleanupPdfPageSafely({ cleanup() { throw new Error('page still rendering'); } }), false);
  assert.equal(cleanupPdfPageSafely(null), false);
  assert.equal(calls, 1);
});

test('PDF.js resource destruction is awaited and rejected cleanup is contained', async () => {
  let destroyed = false;
  const resource = {
    destroy: () => new Promise(resolve => setTimeout(() => { destroyed = true; resolve(); }, 5))
  };
  assert.equal(await safelyDestroyPdfResource(resource), true);
  assert.equal(destroyed, true, 'the operation must wait until PDF.js releases the worker');
  assert.equal(await safelyDestroyPdfResource({ destroy: () => Promise.reject(new Error('worker cleanup failed')) }), false);
  assert.equal(await safelyDestroyPdfResource({}), false);
  assert.equal(await safelyDestroyPdfResource(null), false);
});

test('PDF.js loading tasks are destroyed before parse errors escape', async () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const expected = new Error('PDF parse failed');
  let destroyed = false;
  const task = {
    promise: Promise.reject(expected),
    destroy: async () => {
      await new Promise(resolve => setTimeout(resolve, 5));
      destroyed = true;
    }
  };
  await assert.rejects(
    openPdfDocumentSafely({ getDocument: options => {
      assert.equal(options.data, bytes);
      return task;
    } }, bytes),
    error => error === expected
  );
  assert.equal(destroyed, true);
});

test('PDF.js successful loading leaves document-proxy cleanup to the caller', async () => {
  const proxy = { numPages: 1 };
  let taskDestroyed = false;
  const result = await openPdfDocumentSafely({
    getDocument: () => ({
      promise: Promise.resolve(proxy),
      destroy: () => { taskDestroyed = true; }
    })
  }, new Uint8Array([4, 5, 6]));
  assert.equal(result, proxy);
  assert.equal(taskDestroyed, false);
});

test('exact OCR token lookup returns a source range without normalization or text rewriting', () => {
  const source = 'بسم الله — Bismillah — بسم';
  assert.deepEqual(findExactOCRTokenRange(source, 'بسم'), { start: 0, end: 3 });
  assert.deepEqual(findExactOCRTokenRange(source, 'Bismillah'), { start: 11, end: 20 });
  assert.equal(findExactOCRTokenRange(source, 'bismillah'), null, 'matching remains exact and case-sensitive');
  assert.equal(findExactOCRTokenRange(source, 'الحمد'), null);
  assert.equal(findExactOCRTokenRange(source, ''), null);
  assert.equal(findExactOCRTokenRange(source, '   '), null);
});

test('exact OCR lookup selects a requested repeated occurrence without normalizing or matching inside another word', () => {
  const source = 'بسم الله — Bismillah — بسم — بسمه';
  assert.deepEqual(findExactOCRTokenRange(source, 'بسم', 0), { start: 0, end: 3 });
  assert.deepEqual(findExactOCRTokenRange(source, 'بسم', 1), { start: 23, end: 26 });
  assert.equal(findExactOCRTokenRange(source, 'بسم', 2), null, 'embedded substring in بسمه is not a separate token');
  assert.deepEqual(findExactOCRTokenRange('one one one', 'one', 2), { start: 8, end: 11 });
  assert.equal(findExactOCRTokenRange(source, 'Bismillah', 1), null);
  assert.deepEqual(findExactOCRTokenRange('Á — Á', 'Á', 1), { start: 5, end: 7 });
});


test('OCR geometry maps exact Arabic and Latin occurrences back to page-text ranges', () => {
  const text = 'بسم الله — Bismillah — بسم';
  const geometry = [
    { text: 'بسم', confidence: 42, bbox: { x: 0.1, y: 0.1, width: 0.08, height: 0.03 } },
    { text: 'الله', confidence: 88, bbox: { x: 0.2, y: 0.1, width: 0.09, height: 0.03 } },
    { text: 'Bismillah', confidence: 91, bbox: { x: 0.3, y: 0.2, width: 0.2, height: 0.04 } },
    { text: 'بسم', confidence: 35, bbox: { x: 0.1, y: 0.3, width: 0.08, height: 0.03 } }
  ];
  const ranges = mapOcrGeometryToTextRanges(text, geometry);
  assert.deepEqual(ranges.map(({ wordIndex, token, occurrenceIndex, start, end, confidence }) =>
    ({ wordIndex, token, occurrenceIndex, start, end, confidence })), [
    { wordIndex: 0, token: 'بسم', occurrenceIndex: 0, start: 0, end: 3, confidence: 42 },
    { wordIndex: 1, token: 'الله', occurrenceIndex: 0, start: 4, end: 8, confidence: 88 },
    { wordIndex: 2, token: 'Bismillah', occurrenceIndex: 0, start: 11, end: 20, confidence: 91 },
    { wordIndex: 3, token: 'بسم', occurrenceIndex: 1, start: 23, end: 26, confidence: 35 }
  ]);
});

test('OCR geometry mapping rejects invalid boxes and absent exact tokens without shifting repeated occurrences', () => {
  const text = 'one one';
  const geometry = [
    { text: 'one', confidence: 20, bbox: { x: 2, y: 0, width: 0.1, height: 0.1 } },
    { text: 'absent', confidence: 90, bbox: { x: 0.1, y: 0.1, width: 0.1, height: 0.1 } },
    { text: 'one', confidence: 80, bbox: { x: 0.4, y: 0.1, width: 0.1, height: 0.1 } }
  ];
  const ranges = mapOcrGeometryToTextRanges(text, geometry);
  assert.equal(ranges.length, 1);
  assert.deepEqual(
    { wordIndex: ranges[0].wordIndex, occurrenceIndex: ranges[0].occurrenceIndex, start: ranges[0].start, end: ranges[0].end },
    { wordIndex: 2, occurrenceIndex: 1, start: 4, end: 7 }
  );
});

test('uncertain OCR word boxes are accessible controls that open and search the exact text token', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(app, /document\.createElement\('button'\)/);
  assert.match(app, /marker\.addEventListener\('click', \(\) => openOcrWordInText\(word\.text, occurrenceIndex, wordIndex\)\)/);
  assert.match(app, /function openOcrWordInText\(wordText, occurrenceIndex = 0, geometryIndex = null\)/);
  assert.match(app, /search\.value = token/);
  assert.match(app, /selectedOcrTextMarkup\(/);
  assert.match(app, /state\.pdfSelectedOcrWord = token/);
  assert.match(app, /function locateSelectedOcrTextOnScan\(\)/);
  assert.match(app, /window\.getSelection\(\)/);
  assert.match(app, /mapOcrGeometryToTextRanges/);
  assert.match(app, /pdfSelectedOcrGeometryIndex/);
  assert.match(app, /Localiser la sélection sur le scan/);
  assert.match(app, /selectedMarker\.focus\(\)/);
  assert.match(app, /marker\.dataset\.ocrWordIndex/);
  assert.match(html, /\.pdf-word-overlay\{[^}]*pointer-events:none/);
  assert.match(html, /\.pdf-word-uncertain\{[^}]*pointer-events:auto;cursor:pointer/);
  assert.match(html, /\.pdf-word-uncertain:focus-visible/);
  assert.match(html, /\.pdf-word-uncertain\.is-selected/);
  assert.match(html, /\.pdf-word-uncertain\.is-selected/);
});


test('correction history preserves exact Arabic/French text and rejects malformed snapshots', () => {
  const original = '  بِسْمِ الله — Texte français  ';
  const history = sanitizeCorrectionHistory([
    { text: original, baseText: 'OCR brut', updatedAt: '2026-12-02T17:00:00.000Z', action: 'saved' },
    { text: 'invalid timestamp', updatedAt: 'not-a-date' },
    { text: 42, updatedAt: '2026-12-02T17:00:00.000Z' },
    { text: 'x'.repeat(120001), updatedAt: '2026-12-02T17:00:00.000Z' }
  ]);
  assert.equal(history.length, 1);
  assert.equal(history[0].text, original);
  assert.equal(history[0].baseText, 'OCR brut');
  assert.equal(history[0].action, 'saved');
});

test('correction history is bounded to the newest 20 immutable snapshots', () => {
  let history = [];
  for (let index = 0; index < 25; index += 1) {
    history = appendCorrectionHistory(history, {
      text: 'version-' + index,
      baseText: 'source-' + index,
      updatedAt: new Date(Date.UTC(2026, 11, 2, 17, index)).toISOString(),
      action: 'saved'
    });
  }
  assert.equal(history.length, MAX_CORRECTION_HISTORY_ENTRIES);
  assert.equal(history[0].text, 'version-5');
  assert.equal(history.at(-1).text, 'version-24');
});

test('stored PDF page projection preserves only sanitized correction history', () => {
  const projection = projectStoredPdfPage({
    page: 3,
    text: 'OCR source',
    correctionHistory: [
      { text: '  correction العربية  ', baseText: 'OCR source', updatedAt: '2026-12-02T17:00:00.000Z', action: 'saved' },
      { text: 'bad', updatedAt: 'invalid' }
    ]
  });
  assert.equal(projection.correctionHistory.length, 1);
  assert.equal(projection.correctionHistory[0].text, '  correction العربية  ');
});


test('exact word correction replaces only the selected Arabic/French range and preserves diacritics elsewhere', () => {
  const source = 'قبل بِسْمِ الله — Texte français بعد';
  const start = source.indexOf('بِسْمِ');
  const result = replaceExactWordRange(source, start, start + 'بِسْمِ'.length, 'بِسْمِ', 'اسم');
  assert.ok(result);
  assert.equal(result.text, 'قبل اسم الله — Texte français بعد');
  assert.equal(result.original, 'بِسْمِ');
  assert.equal(result.replacement, 'اسم');
  assert.equal(source, 'قبل بِسْمِ الله — Texte français بعد', 'the OCR source string is immutable');
});

test('exact word correction uses UTF-16 textarea offsets and handles repeated tokens literally', () => {
  const source = 'بسم — بسم — Bismillah';
  const start = source.lastIndexOf('بسم');
  const result = replaceExactWordRange(source, start, start + 3, 'بسم', 'اسم');
  assert.ok(result);
  assert.equal(result.text, 'بسم — اسم — Bismillah');
  assert.equal(result.start, start);
  assert.equal(result.end, start + 3);
});

test('exact word correction rejects stale ranges, multiword replacements, and invalid offsets', () => {
  const source = 'بسم الله — texte';
  assert.equal(replaceExactWordRange(source, 0, 3, 'الحمد', 'الاسم'), null);
  assert.equal(replaceExactWordRange(source, 0, 3, 'بسم', 'اسم جديد'), null);
  assert.equal(replaceExactWordRange(source, -1, 2, 'بسم', 'اسم'), null);
  assert.equal(replaceExactWordRange(source, 0, source.length + 1, 'بسم', 'اسم'), null);
  assert.equal(replaceExactWordRange(source, 0, 0, '', 'اسم'), null);
});

test('reader exposes literal single-word correction controls for corpus and imported PDFs', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('function prepareWordCorrection('));
  assert.ok(app.includes('function applyWordCorrection('));
  assert.ok(app.includes('replaceExactWordRange'));
  assert.ok(app.includes('prepareReaderWordCorrection'));
  assert.ok(app.includes('prepareImportedPdfWordCorrection'));
  assert.ok(app.includes("renderWordCorrectionPanel('corpus'"));
  assert.ok(app.includes("renderWordCorrectionPanel('pdf'"));
  assert.ok(app.includes('spellcheck="false"'));
});

test('classic PWA shell dynamically loads search module and Android builds include it', async () => {
  const [app, index, serviceWorker, androidWorkflow, readerWorkflow] = await Promise.all([
    readFile(new URL('../app.js', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../sw.js', import.meta.url), 'utf8'),
    readFile(new URL('../.github/workflows/android.yml', import.meta.url), 'utf8'),
    readFile(new URL('../.github/workflows/reader-ci.yml', import.meta.url), 'utf8')
  ]);
  assert.equal(app.split(String.fromCharCode(10)).some(line => line.startsWith('import ')), false, 'app.js must remain a classic script for inline handlers');
  assert.ok(app.includes("await import('./library-search.js')"), 'search module is loaded dynamically');
  assert.ok(index.includes('<script src="app.js"></script>'));
  assert.ok(serviceWorker.includes("'./library-search.js'"));
  assert.ok(serviceWorker.includes("const CACHE='miftah-reader-1.2.2'"), 'the updated offline shell must use the bumped cache version');
  assert.ok(androidWorkflow.includes('cp library-search.js www/'));
  assert.ok(androidWorkflow.includes('test -f www/library-search.js'));
  assert.ok(readerWorkflow.includes('cp index.html app.js library-search.js'));
  assert.ok(readerWorkflow.includes('test -f www/library-search.js'));
});


test('offline OCR preparation reports runtime failures instead of aborting diagnostics', async () => {
  const reader = await readFile(new URL('../pdf-reader.js', import.meta.url), 'utf8');
  assert.ok(reader.includes("errors.push('PDF.js : '"));
  assert.ok(reader.includes("errors.push('Tesseract : '"));
  assert.ok(reader.includes("missing.push('pdfjs-runtime')"));
  assert.ok(reader.includes("missing.push('tesseract-runtime')"));
  assert.ok(reader.includes('runtime, errors, languages: [\'ara\', \'fra\']'));
});
