import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const index = JSON.parse(await readFile(new URL('../data/ocr-index.json', import.meta.url), 'utf8'));
const expectedPages = { bourda: 87, idrissiya: 66, barhout: 34 };
const expectedTextPages = { bourda: 85, idrissiya: 65, barhout: 34 };

test('OCR corpus inventory is complete and page records are unique', () => {
  assert.equal(index.length, 187);
  for (const [book, pageCount] of Object.entries(expectedPages)) {
    const entries = index.filter(entry => entry.book === book);
    assert.equal(entries.length, pageCount, book);
    assert.deepEqual(entries.map(entry => entry.page).sort((a, b) => a - b), Array.from({ length: pageCount }, (_, i) => i + 1), book);
    assert.equal(entries.filter(entry => String(entry.text || '').trim()).length, expectedTextPages[book], book);
  }
  const keys = index.map(entry => `${entry.book}:${entry.page}`);
  assert.equal(new Set(keys).size, keys.length, 'book/page key duplicate');
});

test('legacy Idrissiyya pages disclose unknown provenance and never claim confidence',()=>{
  const expectedPages=[1,2,3,4,5,8,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31];
  const legacy=index.filter(entry=>entry.book==='idrissiya'&&entry.extraction==='legacy-indexed-text');
  assert.equal(legacy.length,28);
  assert.deepEqual(legacy.map(entry=>entry.page),expectedPages);
  for(const entry of legacy){
    assert.ok(entry.text.trim().length>0);
    assert.equal(entry.language,'ara');
    assert.equal(entry.direction,'rtl');
    assert.equal(entry.confidence,null);
    assert.equal(entry.verificationStatus,'transcription historique non vérifiée — provenance technique indisponible');
    assert.equal(entry.quality.needsReview,true);
    assert.equal(entry.quality.medianConfidence,null);
    assert.equal(entry.quality.lowConfidence55,null);
    assert.equal(entry.quality.lowConfidence40,null);
    assert.ok(entry.source.includes('origine technique'));
    assert.ok(entry.source.includes('Comparer intégralement à l’image fidèle'));
    assert.ok(entry.quality.flags.some(flag=>flag.includes('Provenance technique et confiance non documentées')));
    assert.equal(entry.uncertainWords,undefined,'no fabricated per-word confidence markers');
  }
});

test('legacy Bourdah OCR pages disclose missing engine and confidence metadata',()=>{
  const expectedPages=[...Array.from({length:77},(_,i)=>i+1),...Array.from({length:8},(_,i)=>i+79)];
  const legacy=index.filter(entry=>entry.book==='bourda'&&entry.extraction==='legacy-indexed-text');
  assert.equal(legacy.length,85);
  assert.deepEqual(legacy.map(entry=>entry.page),expectedPages);
  for(const entry of legacy){
    assert.ok(entry.text.trim().length>0);
    assert.equal(entry.language,'ara');
    assert.equal(entry.direction,'rtl');
    assert.equal(entry.confidence,null);
    assert.equal(entry.verificationStatus,'OCR arabe historique non vérifié — moteur et confiance non documentés');
    assert.equal(entry.quality.needsReview,true);
    assert.equal(entry.quality.medianConfidence,null);
    assert.equal(entry.quality.lowConfidence55,null);
    assert.equal(entry.quality.lowConfidence40,null);
    assert.ok(entry.source.startsWith('OCR arabe — uniquement pour La Bourdah'));
    assert.ok(entry.source.includes('moteur, paramètres et score de confiance non documentés'));
    assert.ok(entry.source.includes('assets/bourda/'+String(entry.page).padStart(3,'0')+'.jpg'));
    assert.ok(entry.quality.flags.some(flag=>flag.includes('moteur, paramètres et confiance non documentés')));
    assert.equal(entry.uncertainWords,undefined,'no fabricated per-word confidence markers');
  }
});

test('Idrissiyya OCR records missing extraction metadata are classified and low-confidence words require review',()=>{
  const expectedPages=[6,7,9,32,33,34,35,36,37,38,39,40,42,43,44,45,46,47,48,49,50,51];
  const pages=index.filter(entry=>entry.book==='idrissiya'&&expectedPages.includes(entry.page));
  assert.equal(pages.length,22);
  assert.deepEqual(pages.map(entry=>entry.page),expectedPages);
  for(const entry of pages){
    assert.equal(entry.extraction,'ocr-indexed');
    assert.equal(entry.language,'ara');
    assert.equal(entry.direction,'rtl');
    assert.equal(entry.verificationStatus,'non vérifié');
    assert.ok(Number.isFinite(entry.confidence));
    assert.ok(entry.source.includes('Tesseract'));
  }
  for(const pageNo of [6,7,9]){
    const entry=pages.find(page=>page.page===pageNo);
    assert.equal(entry.quality.needsReview,true);
    assert.ok(entry.quality.flags.some(flag=>flag.includes('OCR automatique non vérifié')));
    assert.ok(entry.quality.flags.some(flag=>flag.includes('sous 40%')));
    assert.ok(entry.uncertainWords.length>0);
  }
});

test('OCR index integrity hashes and rounded confidence metadata remain consistent', () => {
  let hashCoverage = 0;
  for (const entry of index) {
    const text = typeof entry.text === 'string' ? entry.text : '';
    const textHash = entry.ocrTextSha256 || entry.textSha256;
    if (textHash && text.length) {
      hashCoverage += 1;
      assert.equal(createHash('sha256').update(text, 'utf8').digest('hex'), textHash, `${entry.book} page ${entry.page} text hash`);
    }
    const words = Array.isArray(entry.uncertainWords) ? entry.uncertainWords : [];
    assert.ok(words.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence) && word.confidence >= 0 && word.confidence <= 100), `${entry.book} page ${entry.page} uncertainty tokens`);
    if (words.length === 0) continue; // Image-only candidate metrics are not tokenized into the index.
    for (const threshold of [55, 40]) {
      const stored = entry.quality?.[`lowConfidence${threshold}`];
      if (!Number.isFinite(stored)) continue;
      const below = words.filter(word => word.confidence < threshold).length;
      const roundedBoundary = words.filter(word => word.confidence === threshold).length;
      // Token confidences are rounded in historical index records. A raw count
      // can differ only by tokens rounded exactly onto the threshold.
      assert.ok(below <= stored && stored <= below + roundedBoundary, `${entry.book} page ${entry.page} confidence <${threshold} count`);
    }
  }
  assert.ok(hashCoverage >= 16, 'hash coverage for reviewed OCR/manual text records');
});

test('Bourdah page 78 remains image-only after low-quality color OCR review', () => {
  const entry = index.find(item => item.book === 'bourda' && item.page === 78);
  assert.ok(entry);
  assert.equal(entry.text, '');
  assert.equal(entry.extraction, 'image-only');
  assert.equal(entry.verificationStatus, 'image-only');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.confidence, 42.5);
  assert.equal(entry.quality.medianConfidence, 47);
  assert.equal(entry.quality.wordCount, 45);
  assert.equal(entry.quality.lowConfidence55, 29);
  assert.equal(entry.quality.lowConfidence40, 19);
  assert.equal(entry.sourceImageSha256, '7e0caa5e4b84505eba6b854965fc59d032ae8844513411d36f3de8f186d6172d');
  assert.equal(entry.sourceImageGitBlobSha, 'fbb9d3ef275484d38e70454d074c3304330a4049');
  assert.deepEqual(entry.repositoryImageDimensions, [536, 758]);
  assert.equal(entry.repositoryImageBytes, 67093);
  assert.equal(entry.quality.alternativeCandidates[0].ocrTextSha256, '2d2d92e6149cfe689a127829a66561176c5a7f7c770c3ff3c914fd3ca02b6f5a');
  assert.ok(entry.quality.flags.some(flag => flag.includes('Aucune transcription indexée')));
});

test('Barhout page 1 uses only manually reviewed cover text and keeps source hashes', () => {
  const entry = index.find(item => item.book === 'barhout' && item.page === 1);
  assert.ok(entry);
  assert.equal(entry.text, 'CELCELUTIYE DUASI\nislamiyet.mobi');
  assert.equal(entry.extraction, 'manual-cover-transcription');
  assert.equal(entry.language, 'tr-Latn');
  assert.equal(entry.direction, 'ltr');
  assert.equal(entry.verificationStatus, 'transcription manuelle de couverture — non confirmée par utilisateur');
  assert.equal(entry.confidence, null);
  assert.equal(entry.sourceImageSha256, '973b50558dd8f227ee1c01a2fbe060d84c6d3c0ba0e915630344cae0ab4ddb6a');
  assert.equal(entry.sourceImageGitBlobSha, 'a5387c195e0d5ddb8a4acd581ce87753afde63a7');
  assert.deepEqual(entry.repositoryImageDimensions, [495, 755]);
  assert.equal(entry.repositoryImageBytes, 46512);
  assert.equal(entry.textSha256, '09e3fb0f26c5da5ea99f711b90cbce22b8b83e12d80cfca3a523ae52f1e00655');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.textSha256);
  assert.ok(entry.quality.flags.some(flag => flag.includes('logo') && flag.includes('transcrit')));
});

test('Bourdah page 87 cover stays image-only with repository provenance', () => {
  const cover = index.find(entry => entry.book === 'bourda' && entry.page === 87);
  assert.ok(cover);
  assert.equal(cover.text, '');
  assert.equal(cover.extraction, 'image-only');
  assert.equal(cover.verificationStatus, 'image-only');
  assert.equal(cover.direction, 'rtl');
  assert.equal(cover.confidence, null);
  assert.equal(cover.quality.needsReview, false);
  assert.equal(cover.quality.wordCount, 0);
  assert.deepEqual(cover.repositoryImageDimensions, [536, 758]);
  assert.equal(cover.repositoryImageBytes, 34444);
  assert.equal(cover.sourceImageGitBlobSha, '3a55d6c4dfcd76989d35309e762b325eb9a8ad8f');
  assert.ok(cover.source.includes('Couverture arrière'));
  assert.ok(cover.quality.flags.some(flag => flag.includes('image fidèle conservée')));
});

test('Idrissiyya page 52 candidate has source, RTL, and review metadata', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 52);
  assert.ok(entry);
  assert.ok(entry.text.length > 1000);
  assert.ok(entry.text.includes('خاصية هذا الاسم الشريف'));
  assert.ok(entry.text.includes('الاسم الثانى والثلاثون'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.quality.needsReview, true);
  assert.equal(entry.confidence, 82.9);
  assert.equal(entry.quality.medianConfidence, 91);
  assert.equal(entry.quality.wordCount, 242);
  assert.equal(entry.quality.lowConfidence55, 25);
  assert.equal(entry.quality.lowConfidence40, 13);
  assert.equal(entry.uncertainWords.length, 25);
  assert.ok(entry.source.includes('assets/idrissiya/052.jpg'));
  assert.ok(entry.source.includes('PDF original non disponible'));
  assert.equal(entry.sourceImageSha256, '2e1f29e404c29404da9318c1326e075a7f919b4b47b45baf4f9436895371d7f8');
  assert.equal(entry.ocrTextSha256, '63b243ed003943154d65108280e3cdcd1c748ea909ed754509827f9a682653a7');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 52 OCR confidence counts agree with stored uncertainty markers', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 52);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 25);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 13);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('Idrissiyya page 53 is a low-quality rotated raw OCR candidate with integrity metadata', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 53);
  assert.ok(entry);
  assert.ok(entry.text.length > 1000);
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 90);
  assert.equal(entry.confidence, 71.5);
  assert.equal(entry.quality.medianConfidence, 84);
  assert.equal(entry.quality.wordCount, 259);
  assert.equal(entry.quality.lowConfidence55, 57);
  assert.equal(entry.quality.lowConfidence40, 37);
  assert.equal(entry.uncertainWords.length, 57);
  assert.ok(entry.quality.flags.some(flag => flag.includes('faible qualité')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('37 mots sous 40%')));
  assert.ok(entry.source.includes('rotation 90° antihoraire'));
  assert.ok(entry.source.includes('PDF original non disponible'));
  assert.equal(entry.sourceImageSha256, '667336b4ec3908993b8a8a60511e21d0856e6a55e7e0c9c9e771b1262d06dbc1');
  assert.equal(entry.ocrTextSha256, '06b9fcef109cec877ea50ec49b282c88294f6b04f754bd53c53e4b25c7ec01f5');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 53 OCR uncertainty counts are consistent with exact stored tokens', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 53);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 57);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 37);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('Idrissiyya page 54 raw OCR candidate keeps provenance, RTL and manual-review status', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 54);
  assert.ok(entry);
  assert.equal(entry.text.length, 1280);
  assert.ok(entry.text.startsWith('لماحبه الهية والقبول'));
  assert.ok(entry.text.endsWith('أمر شرييف بطلب رجلا يكون عارفًا علم الأمسماء الروحانية وغير ذلك'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 81.4);
  assert.equal(entry.quality.medianConfidence, 90);
  assert.equal(entry.quality.wordCount, 244);
  assert.equal(entry.quality.lowConfidence55, 30);
  assert.equal(entry.quality.lowConfidence40, 15);
  assert.equal(entry.uncertainWords.length, 30);
  assert.ok(entry.quality.flags.some(flag => flag.includes('PDF original non disponible')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('30 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('15 mots sous 40%')));
  assert.ok(entry.source.includes('assets/idrissiya/054.jpg'));
  assert.ok(entry.source.includes('PDF original non disponible'));
  assert.deepEqual(entry.sourceImageDimensions, [465, 678]);
  assert.equal(entry.sourceImageSha256, 'dc1c94db175210310b17ffc7133dcde2182a8e55df621f34079eb92462a36a37');
  assert.equal(entry.ocrTextSha256, '60bfe5b9dbf73b9be1bff265c85232ea664c30990354584d5239454205913ab0');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 54 OCR uncertainty markers match stored counts and preserve token confidence', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 54);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 30);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 15);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('Idrissiyya page 55 raw OCR candidate keeps source, RTL and review flags', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 55);
  assert.ok(entry);
  assert.equal(entry.text.length, 1264);
  assert.ok(entry.text.startsWith('فوجهنى إليه مولاى إسماعيل'));
  assert.ok(entry.text.includes('ومن كان له جار\nوهر يؤدبه'));
  assert.ok(entry.text.endsWith('وهر يؤدبه ديكتب ذلك الاسم الشريف فى جام زجاح مك ورعقران'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 80.3);
  assert.equal(entry.quality.medianConfidence, 91);
  assert.equal(entry.quality.wordCount, 244);
  assert.equal(entry.quality.lowConfidence55, 33);
  assert.equal(entry.quality.lowConfidence40, 15);
  assert.equal(entry.uncertainWords.length, 33);
  assert.ok(entry.quality.flags.some(flag => flag.toLowerCase().includes('fin de page potentiellement tronquée')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('PDF original non disponible')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('33 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('15 mots sous 40%')));
  assert.ok(entry.source.includes('assets/idrissiya/055.jpg'));
  assert.ok(entry.source.includes('PDF original non disponible'));
  assert.deepEqual(entry.sourceImageDimensions, [459, 679]);
  assert.equal(entry.sourceImageSha256, '660c47c31ba73bd8c6fbce7142c09723ef1434786eaba30135fc3e06d326f1b0');
  assert.equal(entry.ocrTextSha256, 'fed952ec7cc2d8a3488c86c3b8831a340d6cc8d2bd20f147cc35e5f752417017');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 55 OCR uncertainty markers match exact confidence thresholds', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 55);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 33);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 15);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('Idrissiyya page 56 raw OCR candidate preserves source and uncertainty metadata', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 56);
  assert.ok(entry);
  assert.equal(entry.text.length, 1343);
  assert.ok(entry.text.startsWith('وماء ورد فى رق غزال'));
  assert.ok(entry.text.endsWith('والله يقول الحق رهو يهدى السبيل.'));
  assert.ok(entry.text.includes('وهذا الاسم أنزله الله تعالى على سيدنا داود'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 83.3);
  assert.equal(entry.quality.medianConfidence, 91);
  assert.equal(entry.quality.wordCount, 252);
  assert.equal(entry.quality.lowConfidence55, 22);
  assert.equal(entry.quality.lowConfidence40, 12);
  assert.equal(entry.uncertainWords.length, 22);
  assert.ok(entry.quality.flags.some(flag => flag.includes('22 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('12 mots sous 40%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('PDF original non disponible')));
  assert.ok(entry.source.includes('assets/idrissiya/056.jpg'));
  assert.deepEqual(entry.sourceImageDimensions, [448, 677]);
  assert.equal(entry.sourceImageSha256, 'd073b29a870a608d3c4578b8b3226c04e5212bab9c6ec99cae5c6dadbb2c9150');
  assert.equal(entry.ocrTextSha256, '6ae64ec1e2e92bcfa2c107c190b583e20c5c5277a75d5c173c88db6dff9627d0');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 56 OCR uncertainty markers match exact confidence thresholds', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 56);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 22);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 12);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('Idrissiyya page 57 low-quality OCR remains raw, truncated, and integrity checked', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 57);
  assert.ok(entry);
  assert.equal(entry.text.length, 1141);
  assert.ok(entry.text.startsWith('1 ايا'));
  assert.ok(entry.text.endsWith('والاعمال الرديئة ولرله أن يسوب من'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 73.1);
  assert.equal(entry.quality.medianConfidence, 83);
  assert.equal(entry.quality.wordCount, 223);
  assert.equal(entry.quality.lowConfidence55, 51);
  assert.equal(entry.quality.lowConfidence40, 28);
  assert.equal(entry.uncertainWords.length, 51);
  assert.ok(entry.quality.flags.some(flag => flag.includes('faible qualité')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('fin de page tronquée')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('51 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('28 mots sous 40%')));
  assert.ok(entry.source.includes('assets/idrissiya/057.jpg'));
  assert.ok(entry.source.includes('PDF original non disponible'));
  assert.deepEqual(entry.sourceImageDimensions, [453, 673]);
  assert.equal(entry.sourceImageSha256, '1f881975c8b43dff5b453b476d17ec075416fddc52e8b8758bdbb4151e958921');
  assert.equal(entry.ocrTextSha256, '0c85312e7517d02cff7eb931b440c2fbdb4c0e75699811877a045495c35eb655');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 57 OCR uncertainty markers match exact confidence thresholds', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 57);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 51);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 28);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('Idrissiyya page 59 is raw high-resolution PDF OCR with provenance and review markers', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 59);
  assert.ok(entry);
  assert.equal(entry.text.length, 1323);
  assert.ok(entry.text.startsWith('الأخيرة ويقرأ سورة الكوثر'));
  assert.ok(entry.text.endsWith('حتى إن'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.confidence, 81.4);
  assert.equal(entry.quality.medianConfidence, 91);
  assert.equal(entry.quality.wordCount, 257);
  assert.equal(entry.quality.lowConfidence55, 30);
  assert.equal(entry.quality.lowConfidence40, 22);
  assert.equal(entry.uncertainWords.length, 30);
  assert.equal(entry.sourcePdfPage, 59);
  assert.equal(entry.printedPage, 58);
  assert.equal(entry.renderDpi, 300);
  assert.equal(entry.sourcePdfSha256, '7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def');
  assert.equal(entry.renderSha256, '2d53c2e73e609f3f95869254255fc2c488d15169de3f1d7fcc8ca63546aad986');
  assert.deepEqual(entry.sourceImageDimensions, [1995, 2976]);
  assert.equal(entry.repositoryImagePath, 'assets/idrissiya/059.jpg');
  assert.equal(entry.repositoryImageGitBlobSha, '23f6eebd40ae2b9d94b3e382db2ace789ed1a27a');
  assert.deepEqual(entry.repositoryImageDimensions, [449, 670]);
  assert.equal(entry.repositoryImageBytes, 32975);
  assert.equal(entry.ocrTextSha256, '8a93a6838e694597d111c396bc13fa3d5f2b318648ff72aff19aafb56e0463ec');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
  assert.equal(entry.quality.alternativeCandidates[0].confidence, 80.9);
  assert.equal(entry.quality.alternativeCandidates[0].medianConfidence, 91);
  assert.equal(entry.quality.alternativeCandidates[0].wordCount, 251);
  assert.equal(entry.quality.alternativeCandidates[0].lowConfidence55, 31);
  assert.equal(entry.quality.alternativeCandidates[0].lowConfidence40, 17);
  assert.equal(entry.quality.alternativeCandidates[0].ocrTextSha256, '3a27a375217de01c3bec33a8424a2255f37b24cc822663ce232edf5607fb7184');
});

test('page 59 confidence counts and truncation flags match stored uncertainty', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 59);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 30);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 22);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
  assert.ok(entry.quality.flags.some(flag => flag.includes('30 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('22 mots sous 40%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('fin tronquée')));
});

test('Idrissiyya page 58 OCR uses high-resolution original PDF render and retains uncertainty', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 58);
  assert.ok(entry);
  assert.ok(entry.text.length > 1000);
  assert.ok(entry.text.includes('أربعون فائدة'));
  assert.ok(entry.text.includes('يصلى العسشاء'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.confidence, 83.2);
  assert.equal(entry.quality.medianConfidence, 91);
  assert.equal(entry.quality.wordCount, 203);
  assert.equal(entry.quality.lowConfidence55, 20);
  assert.equal(entry.quality.lowConfidence40, 13);
  assert.equal(entry.uncertainWords.length, 20);
  assert.ok(entry.source.includes('PDF original de la Library'));
  assert.equal(entry.sourcePdfPage, 58);
  assert.equal(entry.printedPage, 57);
  assert.equal(entry.renderDpi, 300);
  assert.equal(entry.sourcePdfSha256, '7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def');
  assert.equal(entry.renderSha256, '1234759416dc82242e61fb16895ef0e7dd67119c40a89f5bac5b9d5ba4cfd42d');
  assert.deepEqual(entry.repositoryImageDimensions, [447, 671]);
  assert.equal(entry.repositoryImageSha256, 'a784fbc1cd3d3263bb5731239c2c54df3f51a3debdc155446415c78062b21ab4');
  assert.equal(entry.ocrTextSha256, 'c71dcb2d7264a97f7a176b8165055d872960bfea19cab80b7cedbd15af1607d0');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 58 confidence and uncertain-word metadata are consistent', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 58);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 20);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 13);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
  assert.ok(entry.quality.flags.some(flag => flag.includes('20 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('13 mots sous 40%')));
});

test('Idrissiyya page 60 is raw high-resolution PDF OCR with provenance and review markers', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 60);
  assert.ok(entry);
  assert.equal(entry.text.length, 1224);
  assert.ok(entry.text.startsWith('لروضت السندسيج'));
  assert.ok(entry.text.includes('الاسم السايع والثلاثون'));
  assert.ok(entry.text.endsWith('فإذا مانت'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.confidence, 79.7);
  assert.equal(entry.quality.medianConfidence, 90);
  assert.equal(entry.quality.wordCount, 231);
  assert.equal(entry.quality.lowConfidence55, 33);
  assert.equal(entry.quality.lowConfidence40, 22);
  assert.equal(entry.uncertainWords.length, 33);
  assert.equal(entry.sourcePdfPage, 60);
  assert.equal(entry.printedPage, 59);
  assert.equal(entry.renderDpi, 300);
  assert.equal(entry.sourcePdfSha256, '7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def');
  assert.equal(entry.renderSha256, '81fb8f02ea465f9c29d9a5fb5205fc13946a27b9d1e957ffd097c1aea49bb020');
  assert.deepEqual(entry.sourceImageDimensions, [1982, 3041]);
  assert.equal(entry.repositoryImagePath, 'assets/idrissiya/060.jpg');
  assert.equal(entry.repositoryImageGitBlobSha, '0e109976cdd01da348fd984995e1fce14d98e0a0');
  assert.deepEqual(entry.repositoryImageDimensions, [428, 657]);
  assert.equal(entry.repositoryImageBytes, 27240);
  assert.equal(entry.ocrTextSha256, '64f4b13a7288db8117f9ec2203977ad24cb3fb312468bd503a998083009cfc41');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
  assert.equal(entry.quality.alternativeCandidates[0].confidence, 80.0);
  assert.equal(entry.quality.alternativeCandidates[0].medianConfidence, 90);
  assert.equal(entry.quality.alternativeCandidates[0].wordCount, 227);
  assert.equal(entry.quality.alternativeCandidates[0].lowConfidence55, 31);
  assert.equal(entry.quality.alternativeCandidates[0].lowConfidence40, 21);
  assert.equal(entry.quality.alternativeCandidates[0].ocrTextSha256, 'cfc1621e00855166e79cdc487ee362aa888cb2a07149f58d402b99d6e216365f');
  assert.equal(entry.quality.alternativeCandidates[1].confidence, 79.6);
  assert.equal(entry.quality.alternativeCandidates[1].medianConfidence, 90);
  assert.equal(entry.quality.alternativeCandidates[1].wordCount, 229);
  assert.equal(entry.quality.alternativeCandidates[1].lowConfidence55, 33);
  assert.equal(entry.quality.alternativeCandidates[1].lowConfidence40, 23);
  assert.equal(entry.quality.alternativeCandidates[1].ocrTextSha256, '4c99369dabe082dfc8e15301a0f498e86496a135c1429867f2505e28374d96be');
});

test('page 60 confidence counts and continuation/truncation flags match stored uncertainty', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 60);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 33);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 22);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
  assert.ok(entry.quality.flags.some(flag => flag.includes('33 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('22 mots sous 40%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('fin tronquée')));
});


test('Idrissiyya page 61 is raw high-resolution PDF OCR with provenance and uncertainty', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 61);
  assert.ok(entry);
  assert.equal(entry.text.length, 1052);
  assert.ok(entry.text.startsWith('اله سس سس الروضت الستدسيت'));
  assert.ok(entry.text.includes('يحصل فى قبره لروحه'));
  assert.ok(entry.text.endsWith('بإذن الله تعالى ,'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.confidence, 77.4);
  assert.equal(entry.quality.medianConfidence, 90);
  assert.equal(entry.quality.wordCount, 208);
  assert.equal(entry.quality.lowConfidence55, 38);
  assert.equal(entry.quality.lowConfidence40, 19);
  assert.equal(entry.uncertainWords.length, 38);
  assert.equal(entry.sourcePdfPage, 61);
  assert.equal(entry.printedPage, 60);
  assert.equal(entry.renderDpi, 300);
  assert.equal(entry.sourcePdfSha256, '7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def');
  assert.equal(entry.renderSha256, '1eb1042675eed9e8d86d48e6921ed37443a1473ecf653d005b68e863d33b4a54');
  assert.deepEqual(entry.sourceImageDimensions, [2041, 3125]);
  assert.equal(entry.repositoryImagePath, 'assets/idrissiya/061.jpg');
  assert.equal(entry.repositoryImageGitBlobSha, '44a66a3bbc76bd65b03ddd646a88837ab1e1f7ed');
  assert.deepEqual(entry.repositoryImageDimensions, [441, 675]);
  assert.equal(entry.repositoryImageBytes, 27551);
  assert.equal(entry.ocrTextSha256, 'a9247d262273679cd60f73ba140ebce915c7c1fa35eb3812f1cf524011586e08');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
  assert.equal(entry.quality.alternativeCandidates[0].confidence, 80.8);
  assert.equal(entry.quality.alternativeCandidates[0].medianConfidence, 91);
  assert.equal(entry.quality.alternativeCandidates[0].wordCount, 177);
  assert.equal(entry.quality.alternativeCandidates[0].lowConfidence55, 26);
  assert.equal(entry.quality.alternativeCandidates[0].lowConfidence40, 13);
  assert.equal(entry.quality.alternativeCandidates[0].ocrTextSha256, '78ff913d1ff3b3f1af2fac9e06135de956494172b2fb38a958659fd7cd9f0a9d');
  assert.equal(entry.quality.alternativeCandidates[1].confidence, 78.6);
  assert.equal(entry.quality.alternativeCandidates[1].medianConfidence, 91);
  assert.equal(entry.quality.alternativeCandidates[1].wordCount, 171);
  assert.equal(entry.quality.alternativeCandidates[1].lowConfidence55, 27);
  assert.equal(entry.quality.alternativeCandidates[1].lowConfidence40, 20);
  assert.equal(entry.quality.alternativeCandidates[1].ocrTextSha256, '875a9148a82cbc512a526ba64c0058dc43dabfabd6ab0e40738d7636a1b4bce7');
  assert.equal(entry.quality.alternativeCandidates[2].confidence, 76.7);
  assert.equal(entry.quality.alternativeCandidates[2].medianConfidence, 90);
  assert.equal(entry.quality.alternativeCandidates[2].wordCount, 209);
  assert.equal(entry.quality.alternativeCandidates[2].lowConfidence55, 38);
  assert.equal(entry.quality.alternativeCandidates[2].lowConfidence40, 22);
  assert.equal(entry.quality.alternativeCandidates[2].ocrTextSha256, '53c1e7e9cb32d5e2cc254976e5190d2f8615828ec0fc4289949ad7ba1e91fd1c');
});

test('page 61 uncertainty counts and unrecognized title are flagged', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 61);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 38);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 19);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
  assert.ok(entry.quality.flags.some(flag => flag.includes('38 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('19 mots sous 40%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('titre de section')));
});

test('Idrissiyya page 62 is a raw low-quality scan OCR candidate with integrity metadata', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 62);
  assert.ok(entry);
  assert.equal(entry.text.length, 1004);
  assert.ok(entry.text.startsWith('لسوت #الأسماء الا ريسيت السهروردية'));
  assert.ok(entry.text.endsWith('الاسماء الجليلة القدر واله أعلم'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 75.4);
  assert.equal(entry.quality.medianConfidence, 88);
  assert.equal(entry.quality.wordCount, 187);
  assert.equal(entry.quality.lowConfidence55, 36);
  assert.equal(entry.quality.lowConfidence40, 23);
  assert.equal(entry.uncertainWords.length, 36);
  assert.ok(entry.quality.flags.some(flag => flag.includes('36 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('23 mots sous 40%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('PDF original haute résolution non disponible')));
  assert.ok(entry.source.includes('assets/idrissiya/062.jpg'));
  assert.ok(entry.source.includes('PDF original haute résolution non disponible'));
  assert.deepEqual(entry.sourceImageDimensions, [438, 651]);
  assert.equal(entry.sourceImageSha256, '6e8cf152af14165e6bfa5ca8098537b134fe254f715d51226b4d5eb49c5ba6a2');
  assert.equal(entry.repositoryImageGitBlobSha, 'd9850e018c5764ef3006ca84fe673c642345844a');
  assert.equal(entry.repositoryImageBytes, 24700);
  assert.equal(entry.ocrTextSha256, 'eb1da4110fc9be98b11ea870d5bb7001afa44ce4bfd053c968843acd32bd71b6');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 62 OCR uncertainty markers match exact stored thresholds', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 62);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 36);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 23);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});


test('Idrissiyya page 63 preserves raw OCR completeness, provenance and integrity', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 63);
  assert.ok(entry);
  assert.equal(entry.text.length, 1077);
  assert.ok(entry.text.includes('ياعجيب أعجب الصنائع'));
  assert.ok(entry.text.includes('الاسم الحادى والأربعون'));
  assert.ok(entry.text.endsWith('وهذء أشرف الفرائد.'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 72.6);
  assert.equal(entry.quality.medianConfidence, 85);
  assert.equal(entry.quality.wordCount, 205);
  assert.equal(entry.quality.lowConfidence55, 52);
  assert.equal(entry.quality.lowConfidence40, 24);
  assert.equal(entry.uncertainWords.length, 52);
  assert.equal(entry.sourceImageSha256, '9320e4efd156306ce32a7ab4e86e099596163f20e0047bade7e99bc226d220ad');
  assert.equal(entry.repositoryImageGitBlobSha, '3facc8ce40fb923620a97a3a72d03d8774ee3228');
  assert.equal(entry.repositoryImageBytes, 28354);
  assert.deepEqual(entry.sourceImageDimensions, [454, 666]);
  assert.equal(entry.ocrTextSha256, '3d72361df202b9692dc4dfc9fe72c2e6f1d8cc8d8d63f4297921da9a5fa42d8e');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
  assert.equal(entry.quality.alternativeCandidates[0].confidence, 80.6);
  assert.equal(entry.quality.alternativeCandidates[0].wordCount, 197);
  assert.equal(entry.quality.alternativeCandidates[0].ocrTextSha256, '1e242ea4b7c05d5b7175a86e5496e00c792b132799ae2ce17adb65d9b298d3f5');
  assert.equal(entry.quality.alternativeCandidates[1].confidence, 79.5);
  assert.equal(entry.quality.alternativeCandidates[1].wordCount, 199);
  assert.equal(entry.quality.alternativeCandidates[1].ocrTextSha256, '848163ae3752a54830095b8ae1c9613827cf91897d3ecbe19dd4146df749aec2');
  assert.ok(entry.quality.flags.some(flag => flag.includes('52 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('24 mots sous 40%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('PDF original haute résolution non disponible')));
});

test('page 63 uncertainty markers retain low-confidence OCR tokens without rewriting source', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 63);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 52);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 24);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
  assert.equal(index.find(item => item.book === 'idrissiya' && item.page === 64).text.length, 1059);
});

test('Idrissiyya page 64 high-resolution PDF OCR remains raw with source and integrity metadata', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 64);
  assert.ok(entry);
  assert.equal(entry.text.length, 1059);
  assert.ok(entry.text.startsWith("اعلم يا أخى أن' كل ذاكر اسم"));
  assert.ok(entry.text.endsWith('ثمانية أيام خلت من شهر صفر الخير سنة ‎1١‏ إحدى وعشرين ومائة'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.confidence, 86.6);
  assert.equal(entry.quality.medianConfidence, 92);
  assert.equal(entry.quality.wordCount, 207);
  assert.equal(entry.quality.lowConfidence55, 12);
  assert.equal(entry.quality.lowConfidence40, 5);
  assert.equal(entry.uncertainWords.length, 12);
  assert.ok(entry.quality.flags.some(flag => flag.includes('7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('d63aae861ed2dae9c43b30951e9e757b53b52e9ae6a2dc1fa4b0902d8b3fb66e')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('12 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('5 mots sous 40%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('خاتمة') && flag.includes('non reconnu')));
  assert.equal(entry.sourceImageSha256, '9a8a890b671999ff1e9e6d81bf39a6d2d42a75e17dc1d72ee0ff5b0973f418fa');
  assert.equal(entry.ocrTextSha256, '4fe724a5a7e6f645427fb7e3d6671004bda8eae252ea54f6611f66fe85366854');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
});

test('page 64 uncertain-word metadata matches stored confidence thresholds', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 64);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 12);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 5);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
});

test('Idrissiyya page 65 colophon OCR remains raw with source and integrity metadata', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 65);
  assert.ok(entry);
  assert.equal(entry.text.length, 526);
  assert.ok(entry.text.startsWith('54\n\nالروضة السندسيت'));
  assert.ok(entry.text.includes('وألف وعملت برسم سلطان المغرب'));
  assert.ok(entry.text.includes('سنة 17177'));
  assert.ok(entry.text.includes('عبدالعزيز حسين'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 83.1);
  assert.equal(entry.quality.medianConfidence, 92);
  assert.equal(entry.quality.wordCount, 96);
  assert.equal(entry.quality.lowConfidence55, 8);
  assert.equal(entry.quality.lowConfidence40, 6);
  assert.equal(entry.uncertainWords.length, 8);
  assert.equal(entry.sourcePdfSha256, '7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def');
  assert.equal(entry.sourceImageSha256, '78b9bd0684774e4a9ef0f4e8367b7bafc05506e49364a966d2dea67fdd292fb3');
  assert.deepEqual(entry.sourceImageDimensions, [1283, 1058]);
  assert.equal(entry.repositoryImageGitBlobSha, '513fde52ae1343f4ca313d3a6e302793051e9bd5');
  assert.deepEqual(entry.repositoryImageDimensions, [462, 381]);
  assert.equal(entry.repositoryImageBytes, 16078);
  assert.equal(entry.repositoryImageSha256, 'e5c1efb889c1f03f60902e6546a6a5019ae56962182faae9d506ea9f9799ace5');
  assert.equal(entry.ocrTextSha256, 'b070d02e0e1a64292e717066f83ee9aa8aab1d3c3b95c484a131be70dcba874b');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
  assert.equal(entry.quality.alternativeCandidates[0].confidence, 85.4);
  assert.equal(entry.quality.alternativeCandidates[0].wordCount, 83);
  assert.equal(entry.quality.alternativeCandidates[0].ocrTextSha256, '2beba40873fee04afd38470f3d3b0a0f8a43759c2a418b5fa4b45623a53a7fc3');
  assert.ok(entry.quality.flags.some(flag => flag.includes('dates et chiffres OCR suspects')));
  assert.equal(entry.quality.alternativeCandidates[3].confidence, 76.3);
  assert.equal(entry.quality.alternativeCandidates[3].wordCount, 98);
  assert.equal(entry.quality.alternativeCandidates[3].ocrTextSha256, '65c948434420ce435963a35299aae5edcff40316aac33d8cece08a4e919d8550');
  assert.ok(entry.quality.flags.some(flag => flag.includes('CI scan dépôt') && flag.includes('76,3%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('PSM 11') && flag.includes('première ligne')));
});

test('page 65 uncertainty counts are consistent and page 66 stays image-only after low OCR quality', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 65);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 8);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 6);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));

  const cover = index.find(item => item.book === 'idrissiya' && item.page === 66);
  assert.equal(cover.text, '');
  assert.equal(cover.extraction, 'image-only');
  assert.equal(cover.verificationStatus, 'image-only');
  assert.equal(cover.direction, 'rtl');
  assert.equal(cover.confidence, 43.5);
  assert.equal(cover.quality.medianConfidence, 38.5);
  assert.equal(cover.quality.wordCount, 4);
  assert.equal(cover.quality.lowConfidence55, 3);
  assert.equal(cover.quality.lowConfidence40, 3);
  assert.ok(cover.source.includes('Aucun texte OCR indexé'));
  assert.ok(cover.quality.flags.some(flag => flag.includes('aucun candidat complet exploitable')));
  assert.equal(cover.sourceImageSha256, 'bd9ad64a17dc23c49c8a792b47cf6c420fedd19e7898887884b7cc8a270539f7');
  assert.equal(cover.repositoryImageGitBlobSha, '56cc0a9d462624b6b4932ed39f470db7f2686efa');
  assert.equal(cover.repositoryImageBytes, 22832);
  assert.deepEqual(cover.repositoryImageDimensions, [428, 618]);
});

test('Idrissiyya page 41 raw OCR preserves source scan, RTL and truncation with review warnings', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 41);
  assert.ok(entry);
  assert.equal(entry.text.length, 1331);
  assert.ok(entry.text.startsWith('00' + String.fromCharCode(10, 10) + 'الروضسع'));
  assert.ok(entry.text.includes('الاسم الرابع والعشرون'));
  assert.ok(entry.text.includes('يا حليم'));
  assert.ok(entry.text.endsWith('حتى أنه لو تنفس على'));
  assert.equal(entry.extraction, 'ocr-indexed');
  assert.equal(entry.language, 'ara');
  assert.equal(entry.direction, 'rtl');
  assert.equal(entry.verificationStatus, 'non vérifié');
  assert.equal(entry.rotationDegrees, 0);
  assert.equal(entry.confidence, 72.3);
  assert.equal(entry.quality.medianConfidence, 85);
  assert.equal(entry.quality.wordCount, 263);
  assert.equal(entry.quality.lowConfidence55, 59);
  assert.equal(entry.quality.lowConfidence40, 32);
  assert.equal(entry.uncertainWords.length, 59);
  assert.equal(entry.sourceImageSha256, 'd859020d02f4ea03dbe09b65ab9149e89f73d9e78ef8b5c86ea5cd6365d2624a');
  assert.equal(entry.repositoryImageGitBlobSha, 'c4a08ab6062f1a66f4d9ee1ced7a6b393596bed5');
  assert.deepEqual(entry.sourceImageDimensions, [444, 652]);
  assert.equal(entry.repositoryImageBytes, 25400);
  assert.equal(entry.ocrTextSha256, 'eced03337c92cc98398b96e6ac26890ab1158d73f3e3c92e6c664e53f28e5d9e');
  assert.equal(createHash('sha256').update(entry.text, 'utf8').digest('hex'), entry.ocrTextSha256);
  assert.equal(entry.quality.alternativeCandidates[0].confidence, 71.9);
  assert.equal(entry.quality.alternativeCandidates[0].wordCount, 260);
  assert.equal(entry.quality.alternativeCandidates[0].ocrTextSha256, '6bd777d735fba1313e0de04f6312bfdca30e50079ca96819b9364e1114caf822');
  assert.ok(entry.quality.flags.some(flag => flag.includes('59 mots sous 55%')));
  assert.ok(entry.quality.flags.some(flag => flag.includes('Fin de page tronquée')));
});

test('page 41 OCR uncertainty thresholds match the raw candidate and page 66 remains image-only', () => {
  const entry = index.find(item => item.book === 'idrissiya' && item.page === 41);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 55).length, 59);
  assert.equal(entry.uncertainWords.filter(word => word.confidence < 40).length, 32);
  assert.ok(entry.uncertainWords.every(word => typeof word.text === 'string' && Number.isFinite(word.confidence)));
  assert.equal(index.find(item => item.book === 'idrissiya' && item.page === 66).text, '');
});
