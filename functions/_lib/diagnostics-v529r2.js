// V52.9R2: fixed diagnostic vocabulary, never return provider response body, URL or credentials.
const codes=new Set(["network_error","redirect_blocked","timeout","upstream_http","invalid_json","body_read_error","body_too_large","quote_schema","history_schema","fx_schema","cooldown","invalid_cache","no_observations","unknown"]);
const sources=new Set(["spot","history","fx","internal"]);
export function diagnostic(source,code,status=null){
 return {source:sources.has(source)?source:"internal",code:codes.has(code)?code:"unknown",upstreamStatus:Number.isInteger(status)&&status>=300&&status<=599?status:null};
}
export function tagged(source,code,status=null){
 const e=new Error("data_unavailable");e.diagnostic=diagnostic(source,code,status);return e;
}
export function safeDiagnostic(d){return diagnostic(d?.source,d?.code,d?.upstreamStatus)}
export function fromError(e){return safeDiagnostic(e?.diagnostic)}
