// R8: same authenticated loader as actual page; metadata only, no raw series or secrets.
import {previewHost} from "../_lib/preview-data-v529r.js";
import {loadCopper} from "../_lib/copper-page-v529r6.js";
import {quotaStatus} from "../_lib/copper-gate-v529r8.js";
const reply=(d,status=200)=>Response.json({version:"v529r9",...d},{status,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow"}});
const good=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
export function summarizeCopper(d){
 const rows=d.rows,matched=rows.filter(r=>good(r.krwPerKg)),seven=rows.filter(r=>r.date>=d.sevenFrom),sevenKrw=matched.filter(r=>r.date>=d.sevenFrom);
 const coverage=rows.length>=15&&matched.length>=15&&seven.length>=3&&sevenKrw.length>=3&&rows[0]?.date<=new Date(Date.parse(d.from)+7*86400000).toISOString().slice(0,10)&&rows.at(-1)?.date>=new Date(Date.parse(d.to)-3*86400000).toISOString().slice(0,10);
 const near=(a,b)=>good(a)&&good(b)&&Math.abs(a/b-1)<1e-9;
 const native=d.spot?.usdPerLb*d.fx?.rate;
 const conversion=!!d.krw&&near(d.krw.perLb,native)&&near(d.krw.perGram,native/453.59237)&&near(d.krw.perKg,native/0.45359237)&&near(d.krw.perTonne,native/0.00045359237);
 return {status:d.keyConfigured&&d.spotState==="ok"&&d.historyState==="ok"&&d.spotHttp===200&&d.historyHttp===200&&d.spot?.delayMinutes===15&&coverage&&conversion?"pass":"pending",keyConfigured:d.keyConfigured,spotState:d.spotState,spotHttp:d.spotHttp,historyState:d.historyState,historyHttp:d.historyHttp,delayMinutes:d.spot?.delayMinutes??null,nativeUnit:"USD/lb",quoteAt:d.spot?.updatedAt??null,fxDate:d.fx?.date??null,conversion,history:{requestedFrom:d.from,requestedTo:d.to,actualFrom:rows[0]?.date??null,actualTo:rows.at(-1)?.date??null,observations:rows.length,matchedObservations:matched.length,sevenObservations:seven.length,sevenKrwObservations:sevenKrw.length,coverage}};
}
export async function onRequestGet(context){if(!previewHost(context))return reply({error:"preview_disabled"},404);if(new URL(context.request.url).search)return reply({error:"invalid_request"},400);try{const summary=summarizeCopper(await loadCopper(context)),quota=await quotaStatus(context.env.COPPER_DB);return reply({...summary,status:quota.available?summary.status:"pending",quota})}catch{return reply({status:"pending",error:"internal"},502)}}
