/* Verbatim model and inference provider rendering from Korean-Hanja-Loanword-Annotator, packages/shared/options.js (GPL-3.0-only).
   Shared names are supplied by options.js; no Korean-specific engine logic is imported. */
function refreshModelChoices(selected=modelInput.value) {
  const provider=catalog?.providers.find(item=>item.id===providerInput.value);
  const models=directoryEntry?.models || [...new Map([
    ...(provider?.models||[]).map(model=>({...model,source:'bundled-reference'})),...(providerReference?.models||[])
  ].map(model=>[model.id,model])).values()];
  const search=element('modelSearch')?.value.trim().toLowerCase() || '';
  const selectedModel=models.find(item=>item.id===selected);
  const developerSelect=element('routerDeveloper');
  const isRouter=provider?.id==='openrouter' && developerSelect;
  const developerOf=model=>model.developer || ' unknown';
  let developerFilter='';
  if(developerSelect){
    element('routerDeveloperRow').hidden=!isRouter;
    if(isRouter){
      const developers=[...new Set(models.map(developerOf))].sort((a,b)=>a.localeCompare(b));
      developerFilter=routerDeveloperFilter ?? (selectedModel ? developerOf(selectedModel) : '');
      if(!developers.includes(developerFilter))developerFilter='';
      developerSelect.replaceChildren(new Option(t('allDevelopers'),''),
        ...developers.map(id=>new Option(id===' unknown'?t('unknown'):id,id)));
      developerSelect.value=developerFilter;
    }
  }
  const matches=models.filter(item=>(!developerFilter || developerOf(item)===developerFilter) &&
    (!search || [item.id,item.label,item.developer].some(value=>value?.toLowerCase().includes(search))));
  const groups=new Map();
  for(const model of matches.slice(0,200)){
    const groupName=developerFilter ? '' : model.developer || (directoryEntry ? t('unknown') : '');
    if(!groups.has(groupName))groups.set(groupName,[]);
    groups.get(groupName).push(model);
  }
  const options=[];
  if(selectedModel && !matches.slice(0,200).includes(selectedModel)){
    const outsideDeveloper=developerFilter && developerOf(selectedModel)!==developerFilter;
    const option=new Option(outsideDeveloper ? t('currentModel')+' · '+selectedModel.label : selectedModel.label,selectedModel.id);
    option.disabled=Boolean(outsideDeveloper);
    options.push(option);
  }
  for(const [label,items] of groups){
    const rows=items.map(model=>new Option(model.label===model.id ? model.id : model.label+' · '+model.id,model.id));
    if(!label){options.push(...rows);continue;}
    const group=document.createElement('optgroup');
    group.label=label;group.append(...rows);options.push(group);
  }
  modelSelect.replaceChildren(...options,new Option(t('customModel'),'custom'));
  modelSelect.value=selectedModel?selected:'custom';
  document.querySelector('#customModelRow').hidden=modelSelect.value!=='custom';
  if(element('modelSearchRow')){
    element('modelSearchRow').hidden=models.length<10;
    modelSelect.title=matches.length>200?t('resultsLimited'):'';
  }
  renderDirectoryDetails();
}


function renderRouterProviders() {
  const select=element('routerProvider');
  const search=element('routerSearch').value.trim().toLowerCase();
  const options=routerOptions.filter(item=>item.id===routerSelection || (item.label+' '+item.id).toLowerCase().includes(search));
  const retained=routerSelection && !verifiedRouterProviders && !options.some(item=>item.id===routerSelection);
  select.replaceChildren(new Option(t('chooseProvider'),''),
    ...(retained ? [new Option(routerSelection,routerSelection)] : []),
    ...options.map(item=>new Option(item.label+' · '+item.id,item.id)));
  select.value=retained || options.some(item=>item.id===routerSelection) ? routerSelection : '';
}
