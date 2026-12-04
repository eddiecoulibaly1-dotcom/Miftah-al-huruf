import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const index=JSON.parse(fs.readFileSync(new URL('../data/ocr-index.json',import.meta.url),'utf8'));

function extractFunction(source,name){
  const start=source.indexOf('function '+name+'(');
  assert.notEqual(start,-1,name+' exists');
  const brace=source.indexOf('{',start);
  let depth=0,quote=null,escaped=false;
  for(let i=brace;i<source.length;i++){
    const ch=source[i];
    if(quote){
      if(escaped)escaped=false;
      else if(ch==='\\\\')escaped=true;
      else if(ch===quote)quote=null;
      continue;
    }
    if(ch==="'"||ch==='"')quote=ch;
    else if(ch==='{')depth++;
    else if(ch==='}'){
      depth--;
      if(depth===0)return source.slice(start,i+1);
    }
  }
  throw new Error('Unclosed function '+name);
}
const helperContext=vm.createContext({MANUAL_IDRISSIYA:[],MANUAL_DJALDJALOUTIYA:[]});
vm.runInContext(extractFunction(app,'getBookOCRCoverage')+'\n'+extractFunction(app,'formatBookOCRCoverage'),helperContext);
const getCoverage=helperContext.getBookOCRCoverage;
const formatCoverage=helperContext.formatBookOCRCoverage;
const books={bourda:{pages:87},idrissiya:{pages:66},barhout:{pages:34}};

test('corpus coverage is computed from current OCR-index records, not stale hardcoded counts',()=>{
  const bourda=getCoverage('bourda',books.bourda,index);
  const idrissiya=getCoverage('idrissiya',books.idrissiya,index);
  const barhout=getCoverage('barhout',books.barhout,index);
  assert.deepEqual({total:bourda.total,available:bourda.available,imageOnly:bourda.imageOnly},{total:87,available:85,imageOnly:2});
  assert.deepEqual({total:idrissiya.total,available:idrissiya.available,imageOnly:idrissiya.imageOnly},{total:66,available:65,imageOnly:1});
  assert.deepEqual({total:barhout.total,available:barhout.available,imageOnly:barhout.imageOnly,nativeText:barhout.nativeText,manualCover:barhout.manualCover},{total:34,available:34,imageOnly:0,nativeText:33,manualCover:1});
});

test('catalog labels distinguish native PDF text and manual cover transcription',()=>{
  assert.equal(formatCoverage('bourda',books.bourda,index),'85/87 pages avec texte · 2 image-only');
  assert.equal(formatCoverage('idrissiya',books.idrissiya,index),'65/66 pages avec texte · 1 image-only');
  assert.equal(formatCoverage('barhout',books.barhout,index),'34/34 pages avec texte · 33 couche PDF native · 1 transcription manuelle de couverture');
});

test('home and corpus cards use computed coverage and reader exposes available text in image mode',()=>{
  assert.match(app,/getBookOCRCoverage\(id,b\)/);
  assert.match(app,/formatBookOCRCoverage\(id,b\)/);
  assert.match(app,/mode==='image'&&txt\?/);
  assert.doesNotMatch(app,/mode==='image'&&b\.ocr!=='aucun'/);
  assert.match(app,/Transcription manuelle de couverture/);
  assert.match(app,/Texte natif PDF/);
});

test('manual cover text does not receive a misleading OCR-confidence warning',()=>{
  assert.match(app,/meta\?\.extraction==='manual-cover-transcription'\?'Transcription manuelle de couverture'/);
  assert.match(app,/txt&&isOCRSource&&confidence==null/);
  assert.doesNotMatch(app,/txt&&\(localOCR\|\|meta\?\.extraction!==\'pdf-text-layer\'\)&&confidence==null/);
});


test('coverage reports missing index pages separately from image-only pages and deduplicates page records',()=>{
 const sparse=[{book:'sample',page:1,text:'Texte natif',extraction:'pdf-text-layer'},{book:'sample',page:1,text:'Doublon',extraction:'manual-cover-transcription'},{book:'sample',page:3,text:'',extraction:'ocr'}];
 const result=getCoverage('sample',{pages:4},sparse);
 assert.equal(JSON.stringify({total:result.total,available:result.available,imageOnly:result.imageOnly,missing:result.missing,missingPages:result.missingPages,imageOnlyPages:result.imageOnlyPages,nativeText:result.nativeText,manualCover:result.manualCover}),JSON.stringify({total:4,available:1,imageOnly:1,missing:2,missingPages:[2,4],imageOnlyPages:[3],nativeText:1,manualCover:1}));
});

test('coverage never counts out-of-range pages or malformed page numbers',()=>{
 const result=getCoverage('sample',{pages:2},[{book:'sample',page:0,text:'invalid'},{book:'sample',page:3,text:'outside'},{book:'sample',page:'1',text:'string page'}]);
 assert.equal(JSON.stringify({total:result.total,available:result.available,imageOnly:result.imageOnly,missing:result.missing,missingPages:result.missingPages}),JSON.stringify({total:2,available:0,imageOnly:0,missing:2,missingPages:[1,2]}));
});

test('catalog coverage labels expose pages absent from the index without conflating them with image-only pages',()=>{
 const sparse=[{book:'sample',page:1,text:'Texte',extraction:'pdf-text-layer'},{book:'sample',page:3,text:'',extraction:'ocr'}];
 assert.equal(formatCoverage('sample',{pages:4},sparse),'1/4 pages avec texte · 1 image-only · 2 pages absentes de l’index · 1 couche PDF native');
});
