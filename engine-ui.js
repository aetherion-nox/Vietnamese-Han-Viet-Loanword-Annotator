(()=>{
 const $=id=>document.getElementById(id),send=async m=>{const r=await chrome.runtime.sendMessage(m);if(!r?.ok)throw Error(r?.error||"Extension unavailable");return r};
 function reserve(id,label){const el=$(id);if(!el)return;el.disabled=true;const row=el.closest("label")||el;row.classList.add("va-reserved");if(label){const n=document.createElement("span");n.className="va-reserved-note";n.textContent="（预留）";row.append(n)}}
 function label(id,text){const e=$(id),row=e?.closest("label"),span=row?.querySelector("span");if(span)span.textContent=text}
 function note(id,text){if($(id))$(id).textContent=text}
 note("engineSwitchHeading","纯 LLM 与词源选项");
 label("enableModelReview","启用模型审核（纯 LLM 模式必需）");$("enableModelReview").checked=true;$("enableModelReview").disabled=true;
 for(const [id,t] of [["preloadEngineOnStartup","浏览器启动时预加载本地引擎"],["nameProtection","姓名整段保护（本地校验）"],["filterDictionaryPeople","过滤词典内的人名"],["reviewPosFilter","送审候选词性过滤"],["hanjaReadingCheck","模型直填汉字读音校验"],["reviewLocalConversions","本地标注由模型复核"],["retryInvalidDictionaryChoices","错误词典编号单独补交"],["discardInvalidReviewResults","直接丢弃非法结果、不重试"]]){label(id,t);reserve(id,true)}
 $("hanjaReadingCheckRow").hidden=false;
 label("experimentalHanja","实验性：允许推测汉越词词源");label("experimentalLoanword","实验性：允许推测外来语词源");
 label("smartSegmentation","LLM 整词识别（纯 LLM 模式必需）");$("smartSegmentation").checked=true;$("smartSegmentation").disabled=true;
 label("reviewAllCandidates","全部交给大模型审核（纯 LLM）");$("reviewAllCandidates").checked=true;$("reviewAllCandidates").disabled=true;
 label("manualModelReview","手动聊天审核（关闭则 API 自动审核）");
 note("manualReviewHint","复制提示词，粘贴或导入 JSON。");
 note("batchContextHint","按估算 Token 预算分批，实际容量由模型决定。");note("outputTokenLimitHint","共用时 API 使用手动输出上限；关闭时使用独立 API 上限。");
 label("dictionaryFile","词典文件（ZIP 或数据库）");for(const id of ["dictionaryFile","importDictionary","clearDictionary"])reserve(id,false);
 $("importDictionary").textContent="导入词典（预留）";$("clearDictionary").textContent="移除词典（预留）";
 $("personalDictionary").querySelectorAll("input,button").forEach(x=>x.disabled=true);
 for(const id of ["progressiveAnnotation","requestLoggingEnabled","downloadRequestLogs","downloadFullRequestZip","clearRequestLogs","requestFullLogLimit"])reserve(id,false);
 note("featureStatus","流式标注及完整请求日志：控件已保留，后端暂未接入。");
 const p=document.createElement("label");p.className="inline";p.innerHTML='<input id="vaMarkAll" type="checkbox"><span>所有模型生成结果显示黄色实验性标记</span>';
 $("engineSwitchHeading").after(p);
 const extra=document.createElement("label");extra.className="inline";extra.innerHTML='<input id="vaLanguageGate" type="checkbox"><span>整页标注时检测越南语</span>';p.after(extra);
 const extra2=document.createElement("label");extra2.className="inline";extra2.innerHTML='<input id="vaAutoNew" type="checkbox"><span>整页标注后自动处理新增文本（API 模式）</span>';extra.after(extra2);
 let s=VA.settings(),queue=Promise.resolve();
 const ids=["experimentalHanja","experimentalLoanword","manualModelReview","batchContextTier","manualOutputTokenLimit","apiOutputTokenLimit","matchManualOutputBudget","vaMarkAll","vaLanguageGate","vaAutoNew"];
 function show(){for(const [id,k] of [["experimentalHanja","experimentalHan"],["experimentalLoanword","experimentalLoan"],["matchManualOutputBudget","matchManualOutputBudget"],["vaMarkAll","markAll"],["vaLanguageGate","languageGate"],["vaAutoNew","autoNew"]])$(id).checked=s[k];$("manualModelReview").checked=s.mode==="manual";for(const k of ["batchContextTier","manualOutputTokenLimit","apiOutputTokenLimit"])$(k).value=s[k];$("apiOutputTokenLimit").disabled=s.matchManualOutputBudget}
 function read(){for(const [id,k] of [["experimentalHanja","experimentalHan"],["experimentalLoanword","experimentalLoan"],["matchManualOutputBudget","matchManualOutputBudget"],["vaMarkAll","markAll"],["vaLanguageGate","languageGate"],["vaAutoNew","autoNew"]])s[k]=$(id).checked;s.mode=$("manualModelReview").checked?"manual":"api";s.batchContextTier=$("batchContextTier").value;for(const k of ["manualOutputTokenLimit","apiOutputTokenLimit"])s[k]=Number($(k).value);$("apiOutputTokenLimit").disabled=s.matchManualOutputBudget}
 function save(){read();const snapshot={...s};queue=queue.catch(()=>{}).then(()=>send({type:"patchSettings",settings:Object.fromEntries(["experimentalHan","experimentalLoan","matchManualOutputBudget","markAll","languageGate","autoNew","mode","batchContextTier","manualOutputTokenLimit","apiOutputTokenLimit"].map(k=>[k,snapshot[k]]))})).then(()=>note("engineStatus","设置已保存。")).catch(e=>note("engineStatus",e.message))}
 send({type:"settings"}).then(r=>{s=VA.settings(r.settings);show();for(const id of ids)$(id).addEventListener("change",save);$("resetEngineSwitches").onclick=()=>{s={...s,...Object.fromEntries(["experimentalHan","experimentalLoan","matchManualOutputBudget","markAll","languageGate","autoNew","mode","batchContextTier","manualOutputTokenLimit","apiOutputTokenLimit"].map(k=>[k,VA.defaults[k]]))};show();save()}}).catch(e=>note("engineStatus",e.message));
})();
