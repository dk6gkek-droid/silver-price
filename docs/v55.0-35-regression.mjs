import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {evaluate,compare} from "../quote-compare-v5535.js";
const input={price:"2,000,000",vat:"out",ship:"10,000",extra:"0",sell:"1,700,000",fee:"10,000"};
const calc=(diff={},spot=1800000)=>evaluate({...input,...diff},spot).values;
const a=calc(),b=calc({price:"2230000",vat:"in",ship:"0",sell:"1750000"});
assert.deepEqual(a,{tax:200000,total:2210000,gap:410000,net:1690000,profit:-520000,rate:-520000/2210000,target:2220000,rise:520000/1700000});
assert.equal(b.total,2230000);
assert.equal(b.profit,-490000);
assert.equal(b.rise,.28);
assert.match(compare(a,b,true),/A.*20,000원.*B.*손실이 30,000원/);
assert.match(compare(a,b,false),/개별 계산/);
assert.match(compare(a,a,true),/총액이 같습니다/);
assert.equal(calc({extra:"1000"}).total,2211000);
assert.equal(calc({price:"105"}).tax,11);
assert.equal(calc({sell:"2220000"}).rise,0);
assert.equal(calc({sell:"3000000"}).profit,780000);
assert.equal(calc({},null).gap,undefined);
assert.equal(calc({},null).total,a.total);
for(const price of ["","0","1,00","-1","1000000000","1.5","1e6","NaN","Infinity","1원"])assert.equal(calc({price}).total,undefined);
for(const diff of [{vat:""},{vat:"bad"},{ship:""},{extra:"-3"}])assert.equal(calc(diff).total,undefined);
for(const diff of [{sell:""},{sell:"0"},{sell:"-5"},{fee:""},{fee:"-1"}]){
 const v=calc(diff);
 assert.equal(v.total,a.total);
 for(const key of ["profit","net","rise","target","rate"])assert.equal(v[key],undefined);
}
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("silver-bar-guide.html");
for(const side of ["A","B"])for(const k of ["price","vat","ship","extra","sell","fee",...Object.keys(a)])
 assert.equal(page.split('id="qc-'+side+'-'+k+'"').length,2);
for(const file of ["index.html","silver-price-1kg.html"])assert.match(read(file),/href="\/silver-bar-guide#quote-compare"/);
assert.doesNotMatch(read("quote-compare-v5535.js"),/fetch\(|sendBeacon|localStorage|sessionStorage|innerHTML|gtag\(/);
console.log("35: VAT, costs, optional resale, breakeven, comparison, invalid input and integration passed");
