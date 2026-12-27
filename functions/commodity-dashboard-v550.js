// Read-only preview route. No public page, no data writes or new upstream calls.
import {isPreview} from "./_lib/release-config-v531.js";
import {parseDashboardQuery,renderDashboard} from "./_lib/commodity-dashboard-v550.js";
import {onRequest as analyze} from "./api/commodity-analysis-v550.js";
const headers={"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const plain=(message,status)=>new Response(message,{status,headers:{...headers,"Content-Type":"text/plain; charset=utf-8"}});
export async function onRequest(context){
 if(!isPreview(context)||context.env?.COMMODITY_ANALYSIS_PREVIEW_ENABLED!=="1"||context.env?.COMMODITY_DASHBOARD_PREVIEW_ENABLED!=="1")return plain("Not Found",404);
 if(!["GET","HEAD"].includes(context.request.method))return plain("Method Not Allowed",405);
 const sel=parseDashboardQuery(context.request.url);if(!sel)return plain("Invalid Request",400);
 if(context.request.method==="HEAD")return new Response(null,{headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
 let data=null;
 try{
  const url=new URL("/api/commodity-analysis-v550",context.request.url);url.searchParams.set("currency",sel.currency);url.searchParams.set("days",String(sel.days));
  const r=await analyze({...context,request:new Request(url)});if([200,503].includes(r.status))data=await r.json();
 }catch{}
 let html;
 try{html=renderDashboard(data,sel)}catch{html=renderDashboard(null,sel)}
 return new Response(html,{headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
}
