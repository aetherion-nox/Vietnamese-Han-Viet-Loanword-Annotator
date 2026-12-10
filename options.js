const $=id=>document.getElementById(id),R=KRA_PROVIDER_REGISTRY,send=async m=>{const r=await chrome.runtime.sendMessage(m);if(!r?.ok)throw Error(r?.error||"Extension unavailable");return r};
const report=t=>$("status").textContent=t,bools=["experimental","markAll","languageGate","autoNew"],nums=["manualOutputTokenLimit","cacheLimit"],fields=["provider","endpoint","model","reasoning","routerMode","maxTokens"];
let rows=[],routes=[],routeModel="",directorySeq=0,routeSeq=0,detailSeq=0,localDetail=null;
function apiForm(){const a={};for(const k of fields)a[k]=$(k).value;a.saveKey=$("saveKey").checked;a.routerProvider=$("routerProvider").value;a.routerProviderModel=routeModel;return a}
function credential(){return $("clearKey").checked?"":$("apiKey").value}
const developer=m=>m.developer||(m.id.includes("/")?m.id.split("/")[0]:"");
function applyDirectory(d){
 rows=(d?.models||[]).filter(m=>typeof m.id==="string");const dev=$("developer").value;
 const names=[...new Set(rows.map(developer).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 $("developer").replaceChildren(new Option("全部开发商",""),...names.map(n=>new Option(n,n)));
 if(names.includes(dev))$("developer").value=dev;
 $("catalogInfo").textContent=rows.length+" 个文本模型 · "+(d?.source||"内置建议")+(d?.updatedAt?" · "+new Date(d.updatedAt).toLocaleString():"");
 filterModels();
}
function filterModels(){
 const d=$("developer").value,q=$("modelSearch").value.trim().toLowerCase(),model=$("model").value;
 const list=rows.filter(m=>(!d||developer(m)===d)&&(!q||[m.id,m.label,developer(m)].some(x=>String(x||"").toLowerCase().includes(q))));
 const sorted=list.slice().sort((a,b)=>a.id.localeCompare(b.id));
 $("modelPick").replaceChildren(...sorted.map(m=>new Option((m.label&&m.label!==m.id?m.label+" · ":"")+m.id,m.id)));
 $("models").replaceChildren(...sorted.map(m=>new Option(m.label||m.id,m.id)));
 $("modelPick").value=sorted.some(m=>m.id===model)?model:"";
 $("modelInfo").textContent="";showCapability();
}
function showCapability(){
 const model=$("model").value,p=$("provider").value,live=rows.find(x=>x.id===model),fallback=R.get(p).models.find(x=>x.id===model);
 const c=localDetail?.id===model&&p==="ollama"?{...fallback,...live,...localDetail}:{...fallback,...live};
 const route=routeModel===model?routes.find(x=>x.id===$("routerProvider").value):null;
 const parameters=$("routerMode").value==="only"&&route?.parameters?route.parameters:c.parameters;
 const hasReason=Array.isArray(parameters)?parameters.some(x=>["reasoning","reasoning_effort"].includes(x)):c.thinking&&c.thinking!=="none";
 const efforts=Array.isArray(c.efforts)&&c.efforts.length?c.efforts:R.efforts;
 for(const opt of $("reasoning").options){opt.disabled=opt.value==="off"?c.thinking==="required"||(p==="openrouter"&&!hasReason):opt.value!=="default"&&((p==="openrouter"&&!hasReason)||(c.thinking==="none")||!efforts.includes(opt.value))}
 if($("reasoning").selectedOptions[0]?.disabled)$("reasoning").value="default";
 $("modelInfo").textContent=[c.contextLength?"上下文 "+Number(c.contextLength).toLocaleString()+" Token":"",c.thinking?"思考能力："+c.thinking:"",Array.isArray(parameters)?"支持参数："+parameters.join(", "):""].filter(Boolean).join(" · ");
}
async function loadDirectory(refresh=false){
 const seq=++directorySeq,a=apiForm();
 $("catalogInfo").textContent="正在加载模型目录…";
 try{const r=await send({type:"models",api:a,key:credential(),refresh});if(seq!==directorySeq)return;applyDirectory(r.directory);if(r.warning)$("catalogInfo").textContent+=" · 刷新失败，已保留缓存："+r.warning}
 catch(e){if(seq!==directorySeq)return;$("catalogInfo").textContent="目录获取失败："+e.message+"（可手动输入模型 ID）";}
}
function clearRoutes(){routeSeq++;routes=[];routeModel="";$("routerProvider").replaceChildren(new Option("自动 / 未选择",""));$("routeInfo").textContent="";showCapability()}
async function loadRoutes(refresh=false,preferred=""){
 const a=apiForm();if(a.provider!=="openrouter"||!a.model.includes("/"))return;
 const seq=++routeSeq;$("routeInfo").textContent="正在获取推理供应商…";
 try{const r=await send({type:"routerProviders",api:a,key:credential(),refresh});if(seq!==routeSeq||$("model").value!==a.model)return;routes=r.providers||[];routeModel=a.model;$("routerProvider").replaceChildren(new Option("自动 / 未选择",""),...routes.map(x=>new Option(x.label+" · "+x.id,x.id)));if(routes.some(x=>x.id===preferred))$("routerProvider").value=preferred;$("routeInfo").textContent=routes.length+" 个可用推理供应商";showCapability()}catch(e){if(seq===routeSeq)$("routeInfo").textContent="供应商获取失败："+e.message}
}
async function loadDetail(){const seq=++detailSeq,a=apiForm();if(a.provider!=="ollama"||!a.model)return;try{const r=await send({type:"modelDetail",api:a,key:credential()});if(seq===detailSeq&&$("model").value===a.model){localDetail=r.detail;showCapability()}}catch{}}
function modelChanged(){localDetail=null;detailSeq++;clearRoutes();$("modelPick").value=$("model").value;showCapability();if($("provider").value==="openrouter")loadRoutes();if($("provider").value==="ollama")loadDetail()}
function routeVisibility(){$("routerPanel").hidden=$("provider").value!=="openrouter";$("routerProvider").disabled=$("routerMode").value!=="only";showCapability()}
async function handle(id,fn){$(id).disabled=true;try{await fn()}catch(e){report("错误："+e.message)}finally{$(id).disabled=false}}
(async()=>{
 $("provider").replaceChildren(...R.providers.map(p=>new Option(p.label,p.id)));
 const [{settings:s},{api,hasKey}]=await Promise.all([send({type:"settings"}),send({type:"getApi"})]);
 $("mode").value=s.mode;$("batchContextTier").value=s.batchContextTier;for(const k of bools)$(k).checked=s[k];for(const k of nums)$(k).value=s[k];for(const k of fields)$(k).value=api[k];$("saveKey").checked=api.saveKey;$("apiKey").placeholder=hasKey?"已保存（留空保留）":"API Key";
 $("provider").onchange=()=>{directorySeq++;$("endpoint").value=R.get($("provider").value).endpoint;$("model").value="";$("modelSearch").value="";$("developer").value="";$("reasoning").value="default";$("routerMode").value="balanced";localDetail=null;clearRoutes();applyDirectory({models:R.get($("provider").value).models,source:"bundled-reference"});routeVisibility();loadDirectory()};
 $("developer").onchange=filterModels;$("modelSearch").oninput=filterModels;$("modelPick").onchange=()=>{$("model").value=$("modelPick").value;modelChanged()};$("model").onchange=modelChanged;
 $("routerMode").onchange=()=>{routeVisibility();if($("routerMode").value==="only"&&routeModel!==$("model").value)loadRoutes()};
 $("routerProvider").onchange=showCapability;$("refreshProviders").onclick=()=>handle("refreshProviders",()=>loadRoutes(true,$("routerProvider").value));
 $("saveEngine").onclick=()=>handle("saveEngine",async()=>{const {settings}=await send({type:"settings"});settings.mode=$("mode").value;settings.batchContextTier=$("batchContextTier").value;for(const k of bools)settings[k]=$(k).checked;for(const k of nums)settings[k]=Number($(k).value);await send({type:"saveSettings",settings});report("已保存引擎设置")});
 $("saveApi").onclick=()=>handle("saveApi",async()=>{const a=apiForm();const r=await send({type:"saveApi",api:a,key:$("apiKey").value,clearKey:$("clearKey").checked});$("apiKey").value="";$("clearKey").checked=false;$("apiKey").placeholder=r.hasKey?"已保存（留空保留）":"API Key";$("endpoint").value=r.api.endpoint;report("已保存 API")});
 $("test").onclick=()=>handle("test",async()=>report("连接成功："+(await send({type:"testApi"})).output));
 $("refresh").onclick=()=>handle("refresh",()=>loadDirectory(true));$("publicModels").onclick=()=>handle("publicModels",async()=>{const r=await send({type:"publicModels"});report("公共参考目录已刷新："+r.count+" 个模型");await loadDirectory()});
 routeVisibility();await loadDirectory();
 if(api.provider==="openrouter"&&api.model)await loadRoutes(false,api.routerProviderModel===api.model?api.routerProvider:"");if(api.provider==="ollama")loadDetail();
})().catch(e=>report(e.message));
