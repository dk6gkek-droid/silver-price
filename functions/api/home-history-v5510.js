import {homeHistoryData} from "../_lib/home-history-cache-v5510.js";
export async function onRequestGet(context){
 const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"};
 const {snapshot,stale}=await homeHistoryData(context);
 if(!snapshot)return Response.json({error:"home_history_unavailable"},{status:503,headers:{...headers,"Retry-After":"60"}});
 return Response.json(snapshot.rows,{headers:{...headers,"X-Silver-Cache-State":stale?"stale":"fresh","X-Silver-Cache-Age":String(Math.max(0,Math.round((Date.now()-Date.parse(snapshot.fetchedAt))/1000))),"X-Silver-History-Last-Date":snapshot.rows.at(-1).day}});
}
