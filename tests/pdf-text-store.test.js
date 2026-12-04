const test=require("node:test");
const assert=require("node:assert/strict");
const {pageKey,pageRecord,watchTransaction}=require("../pdf-text-store.js");

test("uses stable document and page keys",()=>{
 assert.equal(pageKey("bourda",7),"bourda:7");
 assert.throws(()=>pageKey("",1),TypeError);
 assert.throws(()=>pageKey("bourda",0),TypeError);
});
test("stores OCR text verbatim and keeps provenance separate",()=>{
 const text="بِسْمِ اللَّهِ — Al-Burda\n";
 const record=pageRecord("bourda",2,{text,status:"ocr-low-confidence",origin:"ocr",confidence:18});
 assert.equal(record.text,text);
 assert.equal(record.status,"ocr-low-confidence");
 assert.equal(record.confidence,18);
 assert.equal(record.key,"bourda:2");
});
test("does not accept a missing or non-text OCR result",()=>{
 assert.throws(()=>pageRecord("bourda",1,null),TypeError);
 assert.throws(()=>pageRecord("bourda",1,{text:42}),TypeError);
});
test("observes transaction completion before requests can finish",async()=>{
 const tx={};
 const done=watchTransaction(tx);
 assert.equal(typeof tx.oncomplete,"function");
 assert.equal(typeof tx.onerror,"function");
 tx.oncomplete();
 await done;
});
test("rejects a failed IndexedDB transaction",async()=>{
 const tx={error:new Error("quota")};
 const done=watchTransaction(tx);
 tx.onerror();
 await assert.rejects(done,/quota/);
});
