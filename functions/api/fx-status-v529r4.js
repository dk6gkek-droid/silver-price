// Preview-only metadata; no Gold API requests and no raw FX payload or credentials.
import {getPreviewFx} from "../_lib/preview-data-v529r.js";
import {isPreview} from "../_lib/release-config-v531.js";
import {fxCoverage} from "../_lib/fx-history-v529r4.js";
import {fromError} from "../_lib/diagnostics-v529r2.js";
const headers={"Cache-Control":"private,no-store"};
export async function onRequestGet(context){
 if(!isPreview(context))return Response.json({error:"preview_disabled"},{status:404,headers});
 if(new URL(context.request.url).search)return Response.json({error:"unexpected_query"},{status:400,headers});
 try{
  const d=await getPreviewFx(context);
  return Response.json({version:"v529r4",source:"Frankfurter",state:d.state,fetchedAt:d.fetchedAt,baselineFetchedAt:d.baselineFetchedAt??null,refreshMode:d.refreshMode??null,refreshFrom:d.refreshFrom??null,refreshTo:d.refreshTo??null,refreshedObservations:d.refreshedObservations??null,period:fxCoverage(d.rows),diagnostic:d.diagnostic??null},{headers});
 }catch(e){return Response.json({version:"v529r4",error:"fx_history_unavailable",diagnostic:fromError(e)},{status:502,headers})}
}
