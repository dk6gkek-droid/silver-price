import {isPreview} from "./_lib/release-config-v531.js";
import {analyzeMonthly,parseMonthlyQuery,renderMonthly} from "./_lib/commodity-monthly-v5515.js";
const headers={"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'","Referrer-Policy":"no-referrer"};
const plain=(s,status,method)=>new Response(method==="HEAD"?null:s,{status,headers:{...headers,"Content-Type":"text/plain; charset=utf-8"}});
export async function onRequest(c){
 const method=c.request.method;
 // No real data on any public host or preview until explicit series rights approval.
 if(!isPreview(c)||c.env?.COMMODITY_MONTHLY_PREVIEW_ENABLED!=="1"||c.env?.COMMODITY_MONTHLY_RIGHTS_APPROVED!=="1")return plain("Not Found",404,method);
 if(!["GET","HEAD"].includes(method))return plain("Method Not Allowed",405,method);
 const years=parseMonthlyQuery(c.request.url);if(years===null)return plain("Invalid Request",400,method);
 let model=null;
 try{
  const object=await c.env?.COMMODITY_MONTHLY_R2?.get("pink-sheet-v5515.json");
  if(object&&Number.isFinite(object.size)&&object.size<=250000){const text=await object.text();if(text.length<=250000)model=analyzeMonthly(JSON.parse(text),years)}
 }catch{}
 return new Response(method==="HEAD"?null:renderMonthly(model,years),{status:model?200:503,headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
}
