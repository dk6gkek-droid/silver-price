import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
const read = name => readFileSync(new URL("../"+name,import.meta.url),"utf8");
function fixture(slug,key) {
  const html = read(slug+".html");
  assert.ok(read("silver-bar-guide.html").includes('href="/'+slug+'#quote-'+key+'"'));
  assert.ok(html.includes('id="quote-'+key+'"'));
  assert.ok(html.includes('src="/quote-check-v5528.js"'));
  const markup = html.split('data-quote-check="'+key+'"')[1].split("</form>")[0];
  const fields = [...markup.matchAll(/<input [^>]*value="(\d+)"/g)].map(m => ({
    valueAsNumber:Number(m[1]), validity:{valid:true}
  }));
  const events = {}, output = {};
  const form = {dataset:{quoteCheck:key}, hidden:true, querySelectorAll:()=>fields,
    querySelector:()=>output, addEventListener:(name,fn)=>{events[name]=fn}};
  runInNewContext(read("quote-check-v5528.js"),{document:{querySelector:()=>form}});
  assert.equal(form.hidden,false);
  const initial = output.textContent;
  fields[0].validity.valid=false;
  events.input();
  assert.match(output.textContent,/허용 범위/);
  fields[0].validity.valid=true;
  return {initial, change(...values){
    values.forEach((v,i)=>{fields[i].valueAsNumber=v});
    events.input();
    return output.textContent;
  }};
}
const pair=fixture("silver-price-500g","pair");
assert.match(pair.initial,/100,000원 더 비쌉니다/);
assert.match(pair.change(1100000,2300001),/100,001원 더 저렴합니다.*1,150,000원/);
assert.match(pair.change(1150000,2300000),/같습니다/);
const coin=fixture("silver-price-1oz","coin");
assert.match(coin.initial,/30.95%.*-23.64%/);
assert.match(coin.change(50000,40000,44000),/-20.00%.*10.00%/);
assert.match(coin.change(50000,40000,0),/-100.00%/);
const rest=fixture("silver-break-even","remaining");
assert.match(rest.initial,/1,555,000원/);
assert.match(rest.change(100000,102000,5000),/견적이 3,000원/);
assert.match(rest.change(100000,110000,5000),/견적이 0원/);
console.log("V55.0-28 quote scenarios and guide links passed");
for (const slug of ["silver-price-500g","silver-price-1oz","silver-bar-guide","silver-break-even"]) {
  assert.ok(read("sitemap.xml").includes("/"+slug+"</loc><lastmod>"+(["silver-bar-guide","silver-break-even"].includes(slug)?"2026-12-30":"2026-12-29")+"</lastmod>"));
}
