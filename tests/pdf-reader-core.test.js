import test from 'node:test';import assert from 'node:assert/strict';import {assessOCRQuality,extractPageText,normalizeSearchText,searchPages} from '../pdf-reader-core.js';
test('extraction joins items while respecting line breaks',()=>{assert.equal(extractPageText([{str:'بسم',hasEOL:false},{str:'الله',hasEOL:true},{str:'الرحمن',hasEOL:true}]),'بسم الله\nالرحمن')});
test('search normalizes Arabic diacritics and alef variants',()=>{assert.deepEqual(searchPages([{page:1,text:'إِنَّ اللهَ'}],'ان الله').map(x=>x.page),[1]);assert.equal(normalizeSearchText('ى ة'),'ي ه')});
test('OCR quality flags empty and noisy pages but remains indicative',()=>{assert.equal(assessOCRQuality('').needsReview,true);assert.equal(assessOCRQuality('١ ٢ ٣ ٤ ٥ ٦ abc').needsReview,true);assert.equal(assessOCRQuality('هذا نص عربي طويل نسبيا للقراءة').needsReview,false)});
test('search returns page previews and page numbering',()=>{assert.deepEqual(searchPages([{page:3,text:'هذا نص مهم'}],'مهم'),[{page:3,preview:'هذا نص مهم'}])});

test('low OCR confidence is flagged for manual verification',()=>{const result=assessOCRQuality('هذا نص عربي طويل نسبيا للقراءة والتحقق',54);assert.equal(result.needsReview,true);assert.ok(result.flags.includes('confiance OCR basse'))});
test('empty PDF page extraction remains empty and does not invent text',()=>{assert.equal(extractPageText([]),'');assert.deepEqual(searchPages([{page:1,text:''}],'العربي'),[])});
