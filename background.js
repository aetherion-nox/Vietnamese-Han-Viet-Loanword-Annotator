importScripts("core.js","vendor/model-catalog.js","vendor/provider-registry.js","vendor/provider-directory.js","vendor/provider-config.js","vendor/api-profiles.js","vendor/model-stream-transport.js","vendor/request-log-classic.js","stream-items.js");
const R=KRA_PROVIDER_REGISTRY,D=KRA_PROVIDER_DIRECTORY,C=KRA_PROVIDER_CONFIG, defaultApi={provider:"openai",endpoint:R.get("openai").endpoint,model:"",maxTokens:16384,reasoning:"default",routerMode:"balanced",routerProvider:"",routerProviderModel:"",saveKey:false};
const pending=new Map();
async function secure(){await Promise.all([chrome.storage.local.setAccessLevel({accessLevel:"TRUSTED_CONTEXTS"}),chrome.storage.session.setAccessLevel({accessLevel:"TRUSTED_CONTEXTS"})])}
const ready=secure();
async function settings(){return VA.settings((await chrome.storage.local.get("vaSettings")).vaSettings)}
const P=KRA_API_PROFILES;
let migration;
async function migrateProfiles(){
 await ready;
 if(!migration)migration=(async()=>{
  const l=await chrome.storage.local.get([P.PROFILE_STORAGE_KEY,P.ACTIVE_PROFILE_KEY,"vaApi","vaKey"]),ss=await chrome.storage.session.get([P.SESSION_KEYS_KEY,"vaKey"]);
  if(Object.keys(l[P.PROFILE_STORAGE_KEY]||{}).length)return;
  const a={...defaultApi,...l.vaApi},id=P.DEFAULT_PROFILE_ID||"default",key=a.saveKey?l.vaKey:ss.vaKey;
  const profile=P.normalizeProfile({...a,id,name:"Default",disableThinking:a.reasoning==="off",reasoningEffort:a.reasoning==="default"?"":a.reasoning,keyStorageMode:a.saveKey?"local":"session",localApiKey:a.saveKey?key||"":"",localReasoningMode:"",localReasoningValue:""},id,"Default");
  await chrome.storage.local.set({[P.PROFILE_STORAGE_KEY]:{[id]:profile},[P.ACTIVE_PROFILE_KEY]:id});
  await chrome.storage.session.set({[P.SESSION_KEYS_KEY]:!a.saveKey&&key?{[id]:key}:{}});
  if(l.vaApi?.maxTokens){const s=await settings();if(s.apiOutputTokenLimit===VA.defaults.apiOutputTokenLimit){s.apiOutputTokenLimit=VA.outputLimit(l.vaApi.maxTokens);s.matchManualOutputBudget=false;await chrome.storage.local.set({vaSettings:s})}}
  await chrome.storage.local.remove(["vaApi","vaKey"]);await chrome.storage.session.remove("vaKey");
 })().catch(e=>{migration=null;throw e});
 return migration;
}
async function config(){
 await migrateProfiles();
 const [l,ss,s]=await Promise.all([chrome.storage.local.get([P.PROFILE_STORAGE_KEY,P.ACTIVE_PROFILE_KEY]),chrome.storage.session.get(P.SESSION_KEYS_KEY),settings()]);
 const profile=l[P.PROFILE_STORAGE_KEY]?.[l[P.ACTIVE_PROFILE_KEY]]||{};
 const api={...defaultApi,...profile,endpoint:profile.endpoint||defaultApi.endpoint,provider:profile.provider||defaultApi.provider,reasoning:profile.disableThinking?"off":profile.reasoningEffort||"default",maxTokens:s.matchManualOutputBudget?s.manualOutputTokenLimit:s.apiOutputTokenLimit,profileId:profile.id};
 return {api,key:ss[P.SESSION_KEYS_KEY]?.[profile.id]||profile.localApiKey||""};
}
function normalized(a,requireModel=true){const p=R.get(a.provider);const endpoint=R.endpoint(String(a.endpoint||p.endpoint),p.id);const model=String(a.model||"").trim();if(requireModel&&!model)throw Error("Model ID required");return {provider:p.id,endpoint,model,maxTokens:VA.outputLimit(a.maxTokens),reasoning:["default","off",...R.efforts].includes(a.reasoning)?a.reasoning:"default",routerMode:R.routes.includes(a.routerMode)?a.routerMode:"balanced",routerProvider:p.id==="openrouter"?String(a.routerProvider||"").slice(0,256):"",routerProviderModel:p.id==="openrouter"?String(a.routerProviderModel||"").slice(0,256):"",routerAdvanced:p.id==="openrouter"?R.advancedOptions(a.routerAdvanced||{}):{},routerProviderParameters:Array.isArray(a.routerProviderParameters)?a.routerProviderParameters:null,profileId:a.profileId||"",localReasoningMode:a.localReasoningMode||"",localReasoningValue:a.localReasoningValue||"",saveKey:!!a.saveKey}}
async function catalogConfig(input={},typedKey=""){
 const old=await config(),a=normalized({...old.api,...input},false);
 const same=old.api.provider===a.provider&&new URL(old.api.endpoint).origin===new URL(a.endpoint).origin;
 return {...a,apiKey:String(typedKey||"").trim()||(same?old.key:"")};
}
async function capability(a,key){
 const bundled=KRA_MODEL_CATALOG.resolve(a),cached=await D.load(a),publicRows=await C.publicMetadata(a.provider),referenceChannel=await C.channel(a.provider);
 const official=cached?.models.find(m=>m.id===a.model),reference=publicRows.find(m=>m.id===a.model);
 let cap=C.mergeModelRule(C.modelRule(referenceChannel,a.model)||bundled||reference,official);
 if(a.provider==="ollama"){
  let detail=await D.loadDetail(a);
  if(!detail)try{detail=await D.refreshDetail({...a,apiKey:key})}catch{}
  if(detail)cap=C.mergeModelRule(cap,detail);
 }
 let route;
 if(a.provider==="openrouter"&&a.routerMode==="only"){
  if(a.routerProviderModel!==a.model||!a.routerProvider)throw Error("请为当前 OpenRouter 模型选择推理供应商");
  const cacheKey="vaRouterEndpoints:"+a.model;
  let endpoints=(await chrome.storage.local.get(cacheKey))[cacheKey];
  if(!endpoints){if(Array.isArray(a.routerProviderParameters)&&a.routerProviderModel===a.model)endpoints=[{id:a.routerProvider,parameters:a.routerProviderParameters}];else endpoints=await D.inferenceProviders(a.model,key);await chrome.storage.local.set({[cacheKey]:endpoints})}
  route=endpoints.find(x=>x.id===a.routerProvider);
  if(!route)throw Error("所选推理供应商不再可用，请刷新供应商列表");
 }
 return {cap,route};
}
async function request(p,signal,requestedLimit,events={}){
 const startedAt=new Date().toISOString(),started=Date.now(),{api,key}=await config(),a=normalized(api),url=new URL(a.endpoint),limit=requestedLimit??a.maxTokens;
 const flags=await chrome.storage.local.get(["progressiveAnnotation","requestLoggingEnabled"]);
 const wantStream=flags.progressiveAnnotation===true,logging=flags.requestLoggingEnabled===true,logger=VARequestLogger;
 let body,protocol="chat",id=null,status=null,raw="",text="",meta=null,streaming=false;
 const emit=events.emit||(()=>{}),appendRaw=part=>{if(logging)raw+=part};
 try{
  if(!key&&!R.keyOptional(url,a.provider))throw Error("API Key required");
  emit({stage:"prepare"});
  const {cap,route}=await capability(a,key);
  streaming=wantStream&&cap?.stream!==false;
  if(a.provider==="anthropic"){protocol="anthropic";body={model:a.model,max_tokens:limit,system:p.system,messages:[{role:"user",content:p.user}],stream:streaming}}
  else if(a.provider==="openai"&&/\/responses\/?$/.test(url.pathname)){protocol="responses";body={model:a.model,input:[{role:"system",content:p.system},{role:"user",content:p.user}],max_output_tokens:limit,store:false,stream:streaming};if(R.efforts.includes(a.reasoning))body.reasoning={effort:a.reasoning}}
  else{
   body=R.adapt({...a,modelCapability:cap,routerProviderParameters:route?.parameters,disableThinking:a.reasoning==="off",reasoningEffort:a.reasoning},{model:a.model,messages:[{role:"system",content:p.system},{role:"user",content:p.user}],max_tokens:limit,stream:streaming},limit);
   if(a.provider==="openrouter"&&a.reasoning==="default"&&!a.routerAdvanced?.reasoning_max_tokens){delete body.reasoning;delete body.reasoning_effort}
   if(a.provider==="deepseek"&&a.reasoning==="off")body.thinking={type:"disabled"};
   if(a.provider==="ollama")protocol="ollama";
   if(a.provider==="lmstudio"&&a.localReasoningMode==="native"){protocol="lmstudio";url.pathname="/api/v1/chat"}
  }
  const headers=R.headers(a.provider,key);
  id=await logger.start({startedAt,model:a.model,provider:a.provider,endpoint:url.href,stream:streaming,body,headers,payloadStats:{targets:events.count||0},operationId:events.requestId||"",attempt:1},[key]);
  emit({stage:"request",streaming,model:a.model,limit,logId:id});
  const res=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),signal,redirect:"error",credentials:"omit"});
  status=res.status;emit({stage:"response",status});
  if(!res.ok){const errorBody=await res.text();appendRaw(errorBody);throw Error("HTTP "+status+": "+errorBody.slice(0,500))}
  const parse=VAItemStream(row=>emit({stage:"item",row}));
  text=await VAReadModelContent(res,{protocol,signal,onStarted:()=>emit({stage:"stream"}),onDelta:delta=>{text+=delta;events.activity?.();parse(delta)},onRaw:part=>{events.activity?.();appendRaw(part)},onMetadata:d=>meta=d,maxContentChars:16000000});
  if(typeof text!=="string"||!text.trim())throw Error("Empty text response");
  let parsed=null;try{parsed=JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,""))}catch{}
  await logger.finish(id,{finishedAt:new Date().toISOString(),elapsedMs:Date.now()-started,status,response:{parsed,text,raw,metadata:meta}},[key]);
  return text;
 }catch(e){
  if(!id&&logging)id=await logger.start({startedAt,model:a.model,provider:a.provider,endpoint:url.href,stream:streaming,body,operationId:events.requestId||""},[key]);
  await logger.finish(id,{finishedAt:new Date().toISOString(),elapsedMs:Date.now()-started,status,error:String(e.message||e),response:{text,raw,metadata:meta},detail:e.detail||""},[key]);
  throw e;
 }
}
function ui(sender){return sender.url?.startsWith(chrome.runtime.getURL(""))}
async function dispatch(m,sender){await ready;switch(m.type){
 case "DELETE_MODEL_REQUEST_LOG_ENTRY":if(!ui(sender))throw Error("Extension UI only");return {removed:await VARequestLogger.remove(m.id)};
 case "SET_MODEL_REQUEST_LOG_LIMIT":if(!ui(sender))throw Error("Extension UI only");return {limit:await VARequestLogger.setLimit(m.limit)};
 case "CLEAR_MODEL_REQUEST_LOGS":if(!ui(sender))throw Error("Extension UI only");await VARequestLogger.clear();return {};
 case "migrateProfiles":if(!ui(sender))throw Error("Extension UI only");await migrateProfiles();return {};
 case "REFRESH_CONTEXT_MENU":return {};
 case "TEST_API":if(!ui(sender))throw Error("Extension UI only");return {message:(await request({system:"Reply only OK.",user:"OK"},AbortSignal.timeout(60000))).slice(0,300)};
 case "patchSettings":{if(!ui(sender))throw Error("Extension UI only");const s=VA.settings({...await settings(),...m.settings});await chrome.storage.local.set({vaSettings:s});return {settings:s}}
 case "settings":{const {api,key}=await config();return {settings:await settings(),apiReady:!!api.model&&(!!key||R.keyOptional(new URL(api.endpoint),api.provider)),apiOutputTokenLimit:VA.outputLimit(api.maxTokens),progressive:(await chrome.storage.local.get("progressiveAnnotation")).progressiveAnnotation===true}}
 case "saveSettings":{if(!ui(sender))throw Error("Extension UI only");const s=VA.settings(m.settings);await chrome.storage.local.set({vaSettings:s});return {settings:s}}
 case "getApi":{if(!ui(sender))throw Error("Extension UI only");const {api,key}=await config();return {api,hasKey:!!key}}
 case "saveApi":throw Error("Use API profile settings");
 case "testApi":if(!ui(sender))throw Error("Extension UI only");return {output:(await request({system:"Reply only OK.",user:"OK"},AbortSignal.timeout(60000))).slice(0,300)};
 case "models":{
  if(!ui(sender))throw Error("Extension UI only");
  const a=await catalogConfig(m.api,m.key),cached=await D.load(a);
  if(m.refresh){
   try{return {directory:await D.discover(a)}}catch(e){if(cached)return {directory:cached,warning:String(e.message||e)};throw e}
  }
  if(cached)return {directory:cached};
  if(a.provider==="openrouter")return {directory:await D.discover(a)};
  const publicRows=await C.publicMetadata(a.provider);
  return {directory:{models:publicRows.length?publicRows:R.get(a.provider).models,source:publicRows.length?"models.dev":"bundled-reference"}};
 }
 case "publicModels":if(!ui(sender))throw Error("Extension UI only");return {count:await C.refreshPublicCatalog()};
 case "routerProviders":{
  if(!ui(sender))throw Error("Extension UI only");const a=await catalogConfig(m.api,m.key);
  if(a.provider!=="openrouter")throw Error("OpenRouter only");
  const cacheKey="vaRouterEndpoints:"+a.model;
  if(!m.refresh){const cached=(await chrome.storage.local.get(cacheKey))[cacheKey];if(cached)return {providers:cached}}
  const providers=await D.inferenceProviders(a.model,a.apiKey);await chrome.storage.local.set({[cacheKey]:providers});return {providers};
 }
 case "modelDetail":{
  if(!ui(sender))throw Error("Extension UI only");const a=await catalogConfig(m.api,m.key);
  if(a.provider!=="ollama")throw Error("Ollama only");return {detail:await D.refreshDetail(a)};
 }
 case "review":{
  if(!sender.tab||sender.frameId!==0)throw Error("Content script only");const s=await settings();if(s.mode!=="api")throw Error("Enable API mode first");
  const items=m.items;if(!Array.isArray(items)||!items.length||items.length>100000||items.some(x=>!x||typeof x.id!=="string"||typeof x.text!=="string"||x.text.length>2500)||new Set(items.map(x=>x.id)).size!==items.length||items.reduce((a,x)=>a+x.text.length,0)>3000000)throw Error("Invalid batch");
  const {api}=await config(),plan=VA.budget(items,s,api.maxTokens);if(!plan.fits)throw Error("Batch exceeds context/output budget");
  const id=sender.tab.id;if(pending.has(id))throw Error("Request already running");
  const c=new AbortController();pending.set(id,c);let timer,queue=Promise.resolve();
  const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>c.abort(Error("模型超过 180 秒未返回进展")),180000)};reset();
  const emit=event=>{reset();if(m.requestId)queue=queue.then(()=>chrome.tabs.sendMessage(id,{type:"vaProgress",requestId:m.requestId,...event},{frameId:0})).catch(()=>{})};
  try{const raw=await request(VA.prompt(items,s),c.signal,plan.requestedOutputTokens,{emit,activity:reset,count:items.length,requestId:m.requestId});await queue;return {raw}}
  catch(e){await queue;return {failure:String(e.message||e),discardPartial:e.discardPartial===true}}
  finally{clearTimeout(timer);pending.delete(id)}
 }
 case "cancel":if(sender.tab)pending.get(sender.tab.id)?.abort();return {};
 default:throw Error("Unknown message")}}
chrome.runtime.onMessage.addListener((m,s,r)=>{if(!m?.type)return;dispatch(m,s).then(x=>r({ok:true,...x}),e=>r({ok:false,error:String(e.message||e)}));return true});
chrome.runtime.onInstalled.addListener(()=>{chrome.contextMenus.removeAll(()=>{for(const [id,title,contexts] of [["page","标注越南语网页",["page"]],["selection","标注所选文字",["selection"]],["restore","恢复原文",["page"]]])chrome.contextMenus.create({id,title,contexts,documentUrlPatterns:["https://*/*","http://*/*"]})})});
chrome.contextMenus.onClicked.addListener((i,t)=>{if(t?.id)chrome.tabs.sendMessage(t.id,{action:i.menuItemId}).catch(()=>{})});
chrome.tabs.onRemoved.addListener(id=>pending.get(id)?.abort());
