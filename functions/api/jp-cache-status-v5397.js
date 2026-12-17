// Read-only public health snapshot: no provider requests, writes, keys or raw payloads.
import {assetHost} from "../_lib/release-config-v531.js";
import {readJpCalculator} from "../_lib/jp-calculator-v5393.js";
const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow"}});
export async function onRequestGet(c){
 if(!assetHost(c))return reply({error:"disabled"},404);
 if(new URL(c.request.url).search)return reply({error:"invalid_request"},400);
 try{
  const q=await readJpCalculator(c),metals=Object.fromEntries(["XAG","XAU","XPT","XPD"].map(s=>{const d=q[s];return [s,{state:d?(d.fx?"jpy_available":"usd_only"):"unavailable",quoteAt:d?.updatedAt??null,fxDate:d?.fx?.date??null,fxFetchedAt:d?.fxFetchedAt??null}]}));
  return reply({version:"V53.9.7",checkedAt:new Date().toISOString(),scope:"cache_only",metals})
 }catch{return reply({error:"cache_unavailable"},503)}
}