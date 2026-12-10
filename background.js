importScripts("core.js","vendor/model-catalog.js","vendor/provider-registry.js","vendor/provider-directory.js","vendor/provider-config.js");
const R=KRA_PROVIDER_REGISTRY,D=KRA_PROVIDER_DIRECTORY,C=KRA_PROVIDER_CONFIG, defaultApi={provider:"openai",endpoint:R.get("openai").endpoint,model:"",maxTokens:16384,reasoning:"default",routerMode:"balanced",routerProvider:"",routerProviderModel:"",saveKey:false};
const pending=new Map();
async function secure(){await Promise.all([chrome.storage.local.setAccessLevel({accessLevel:"TRUSTED_CONTEXTS"}),chrome.storage.session.setAccessLevel({accessLevel:"TRUSTED_CONTEXTS"})])}
const ready=secure();
async function settings(){return VA.settings((await chrome.storage.local.get("vaSettings")).vaSettings)}
async function config(){const l=await chrome.storage.local.get(["vaApi","vaKey"]),session=await chrome.storage.session.get("vaKey");const api={...defaultApi,...l.vaApi};return {api,key:(api.saveKey?l.vaKey:session.vaKey)||""}}
function normalized(a,requireModel=true){const p=R.get(a.provider);const endpoint=R.endpoint(String(a.endpoint||p.endpoint),p.id);const model=String(a.model||"").trim();if(requireModel&&!model)throw Error("Model ID required");return {provider:p.id,endpoint,model,maxTokens:VA.outputLimit(a.maxTokens),reasoning:["default","off",...R.efforts].includes(a.reasoning)?a.reasoning:"default",routerMode:R.routes.includes(a.routerMode)?a.routerMode:"balanced",routerProvider:p.id==="openrouter"?String(a.routerProvider||"").slice(0,256):"",routerProviderModel:p.id==="openrouter"?String(a.routerProviderModel||"").slice(0,256):"",routerAdvanced:p.id==="openrouter"?R.advancedOptions(a.routerAdvanced||{}):{},saveKey:!!a.saveKey}}
async function catalogConfig(input={},typedKey=""){
 const old=await config(),a=normalized({...old.api,...input},false);
 const same=old.api.provider===a.provider&&new URL(old.api.endpoint).origin===new URL(a.endpoint).origin;
 return {...a,apiKey:String(typedKey||"").trim()||(same?old.key:"")};
}
async function capability(a,key){
 const bundled=KRA_MODEL_CATALOG.resolve(a),cached=await D.load(a),publicRows=await C.publicMetadata(a.provider);
 const official=cached?.models.find(m=>m.id===a.model),reference=publicRows.find(m=>m.id===a.model);
 let cap=C.mergeModelRule(bundled||reference,official);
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
  if(!endpoints){endpoints=await D.inferenceProviders(a.model,key);await chrome.storage.local.set({[cacheKey]:endpoints})}
  route=endpoints.find(x=>x.id===a.routerProvider);
  if(!route)throw Error("所选推理供应商不再可用，请刷新供应商列表");
 }
 return {cap,route};
}
async function request(p,signal,requestedLimit){const {api,key}=await config(),a=normalized(api),url=new URL(a.endpoint),limit=requestedLimit??a.maxTokens;let body;if(!key&&!R.keyOptional(url,a.provider))throw Error("API Key required");
 if(a.provider==="anthropic")body={model:a.model,max_tokens:limit,system:p.system,messages:[{role:"user",content:p.user}]};
 else if(a.provider==="openai"&&/\/responses\/?$/.test(url.pathname)){body={model:a.model,input:[{role:"system",content:p.system},{role:"user",content:p.user}],max_output_tokens:limit,store:false};if(R.efforts.includes(a.reasoning))body.reasoning={effort:a.reasoning}}
 else{const {cap,route}=await capability(a,key);body=R.adapt({...a,modelCapability:cap,routerProviderParameters:route?.parameters,disableThinking:a.reasoning==="off",reasoningEffort:a.reasoning},{model:a.model,messages:[{role:"system",content:p.system},{role:"user",content:p.user}],max_tokens:limit,stream:false},limit);if(a.provider==="openrouter"&&a.reasoning==="default"){delete body.reasoning;delete body.reasoning_effort}if(a.provider==="deepseek"&&a.reasoning==="off")body.thinking={type:"disabled"}}
 const res=await fetch(url,{method:"POST",headers:R.headers(a.provider,key),body:JSON.stringify(body),signal,redirect:"error"});if(!res.ok)throw Error("HTTP "+res.status+": "+(await res.text()).slice(0,300));const d=await res.json();const text=d.choices?.[0]?.message?.content??d.message?.content??d.output_text??d.output?.flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text).join("")??d.content?.filter(x=>x.type==="text").map(x=>x.text).join("");if(typeof text!=="string"||!text.trim())throw Error("Empty text response");return text}
function ui(sender){return sender.url?.startsWith(chrome.runtime.getURL(""))}
async function dispatch(m,sender){await ready;switch(m.type){
 case "settings":{const {api}=await config();return {settings:await settings(),apiReady:!!api.model,apiOutputTokenLimit:VA.outputLimit(api.maxTokens)}}
 case "saveSettings":{if(!ui(sender))throw Error("Extension UI only");const s=VA.settings(m.settings);await chrome.storage.local.set({vaSettings:s});return {settings:s}}
 case "getApi":{if(!ui(sender))throw Error("Extension UI only");const {api,key}=await config();return {api,hasKey:!!key}}
 case "saveApi":{if(!ui(sender))throw Error("Extension UI only");const a=normalized(m.api,false),old=await config();if(a.provider==="openrouter"&&a.routerMode==="only"&&(!a.routerProvider||a.routerProviderModel!==a.model))throw Error("请为当前模型选择推理供应商");if(!m.key&&!m.clearKey&&old.key&&(old.api.provider!==a.provider||new URL(old.api.endpoint).origin!==new URL(a.endpoint).origin))throw Error("Changing provider/origin: re-enter or clear API Key");const key=m.clearKey?"":String(m.key||"").trim()||old.key;await chrome.storage.local.set({vaApi:a});await chrome.storage.local.remove("vaKey");await chrome.storage.session.remove("vaKey");if(key)await (a.saveKey?chrome.storage.local:chrome.storage.session).set({vaKey:key});return {api:a,hasKey:!!key}}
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
 case "review":{if(!sender.tab||sender.frameId!==0)throw Error("Content script only");const s=await settings();if(s.mode!=="api")throw Error("Enable API mode first");const items=m.items;if(!Array.isArray(items)||!items.length||items.length>100000||items.some(x=>!x||typeof x.text!=="string"||x.text.length>2500)||items.reduce((a,x)=>a+x.text.length,0)>3000000)throw Error("Invalid batch");const {api}=await config();const plan=VA.budget(items,s,api.maxTokens);if(!plan.fits)throw Error("Batch exceeds context/output budget");const id=sender.tab.id;if(pending.has(id))throw Error("Request already running");const c=new AbortController();pending.set(id,c);const timer=setTimeout(()=>c.abort(),180000);try{return {raw:await request(VA.prompt(items,s),c.signal,plan.requestedOutputTokens)}}finally{clearTimeout(timer);pending.delete(id)}}
 case "cancel":if(sender.tab)pending.get(sender.tab.id)?.abort();return {};
 default:throw Error("Unknown message")}}
chrome.runtime.onMessage.addListener((m,s,r)=>{if(!m?.type)return;dispatch(m,s).then(x=>r({ok:true,...x}),e=>r({ok:false,error:String(e.message||e)}));return true});
chrome.runtime.onInstalled.addListener(()=>{chrome.contextMenus.removeAll(()=>{for(const [id,title,contexts] of [["page","标注越南语网页",["page"]],["selection","标注所选文字",["selection"]],["restore","恢复原文",["page"]]])chrome.contextMenus.create({id,title,contexts,documentUrlPatterns:["https://*/*","http://*/*"]})})});
chrome.contextMenus.onClicked.addListener((i,t)=>{if(t?.id)chrome.tabs.sendMessage(t.id,{action:i.menuItemId}).catch(()=>{})});
chrome.tabs.onRemoved.addListener(id=>pending.get(id)?.abort());
