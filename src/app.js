const pd=PluralDeck,$=id=>document.getElementById(id);
const pristine="<!doctype html>\n"+document.documentElement.outerHTML+"\n";
const svgNS="http://www.w3.org/2000/svg";
function icon(name){
  const svg=document.createElementNS(svgNS,"svg");
  const use=document.createElementNS(svgNS,"use");
  svg.setAttribute("aria-hidden","true");use.setAttribute("href","#i-"+name);svg.append(use);
  return svg;
}
function el(tag,cls,...parts){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  for(const p of parts)if(p!==null&&p!==undefined&&p!==false)node.append(p);
  return node;
}
const box=(cls,...p)=>el("div",cls,...p);
const span=(cls,...p)=>el("span",cls,...p);
const text=(s,cls="hint")=>el("p",cls,s);
function btn(label,fn,cls="",id="",pic=""){
  const b=el("button",cls);
  b.type="button";if(id)b.id=id;
  if(pic)b.append(icon(pic));
  if(label)b.append(span("buttonText",label));
  b.addEventListener("click",()=>safely(fn));
  return b;
}
function glyph(pic,label,fn,id="",cls=""){
  const b=btn("",fn,"icon "+cls,id,pic);
  b.setAttribute("aria-label",label);b.title=label;return b;
}
function toggle(label,fn,active,cls,id,pic){
  const b=btn(label,fn,cls,id,pic);
  b.setAttribute("aria-pressed",String(active));return b;
}
function select(label,entries,value,update,id=""){
  const s=el("select");
  if(id)s.id=id;
  s.setAttribute("aria-label",label);
  for(const [v,name] of entries)s.add(new Option(name,String(v)));
  s.value=String(value);
  s.onchange=()=>safely(()=>update(s.value));
  return s;
}
function save(name,data,mime="application/json"){
  const url=URL.createObjectURL(new Blob([data],{type:mime+";charset=utf-8"}));
  const a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function error(err){
  const e=err instanceof pd.DeckError?err:new pd.DeckError("internal");
  const n=$("modal").open&&$("formError")?$("formError"):$("notice");
  n.hidden=false;n.textContent=e.local(zh);
  n.scrollIntoView({block:"nearest"});
}
function safely(fn){
  try{
    $("notice").hidden=true;
    if($("formError"))$("formError").hidden=true;
    const result=fn();if(result?.catch)result.catch(error);
  }catch(err){error(err);}
}
function focus(id){
  const node=$(id);if(node)node.focus({preventScroll:true});
}
const announce=str=>{$("live").textContent=str;};
let m,sample="locker",view="cases",mode="saved",selected=0,detail="gap",lang="",
  gap=0,alternative,cache,offset=0,mapOffset=0,which=null,filter="all",localeFilter="",undoStack=[],
  revision=0,inFlight=0,lastResult="",lastReplay=null;
const limit=12;
const listed=()=>pd.choice(m,mode);
const hitState=b=>!b.reachable?"outside":pd.contains(m.current,b.id)?"covered":"missing";
function hintFor(id){
  if(id===m.missing[0])return m.plans.hint;
  if(cache?.id!==id)cache={id,hint:pd.replacement(m,id)};
  return cache.hint;
}
function reveal(){
  const region=document.querySelector(".inspector");
  if(!region)return;
  region.tabIndex=-1;
  region.focus({preventScroll:true});
  region.scrollIntoView({block:"start"});
}
function revealNarrow(){
  if(matchMedia("(max-width:880px)").matches)reveal();
}

function initScreen(){
  mode="saved";view="cases";gap=0;offset=0;alternative=undefined;
  filter="all";localeFilter="";mapOffset=0;which=null;
  const swap=m.plans.hint.swap;
  selected=swap?swap.number-1:m.missing.length?-1:0;
  offset=selected<0?0:Math.floor(selected/limit)*limit;
  detail=m.missing.length?"gap":"row";
  lang=m.missing.length?m.branches[m.missing[0]].locale:m.locales[0];
  cache=undefined;
}

function setData(data,name,keep=false,info=""){
  const next=pd.audit(data);
  pd.dryRun(next,"saved");
  if(keep){
    undoStack.push({project:m.project,sample});
    if(undoStack.length>6)undoStack.shift();
  }else undoStack=[];
  revision++;inFlight++;sample=name;m=next;lastResult=info;
  initScreen();lastReplay=null;
  if($("modal").open)$("modal").close();
  draw();
  if(info)announce(info);
}
function undo(){
  const previous=undoStack.pop(),rest=undoStack;
  if(!previous)return;
  setData(previous.project,previous.sample,false,t("Undone","已撤销"));
  undoStack=rest;draw("undo");
}
function sampleData(name){
  setData(examples[name],name,!!m,t("Example loaded","已载入示例"));
}
function changePin(n){
  const pins=m.pins.includes(n)?m.pins.filter(x=>x!==n):[...m.pins,n].sort((a,b)=>a-b);
  const oldMode=mode,prior=offset;
  setData({...m.project,pins},sample,true,t("Pins updated","已更新锁定项"));
  if(oldMode==="saved"){
    if(n>prior&&n<=prior+limit)offset=prior;
    draw("pin-"+n);
  }
}
function jump(whichView){
  if(whichView==="compare"&&!comparisonState){
    startComparison(examples.before,examples.after,"alerts");
    if(!sample)pairEditor("active");
    return;
  }
  view=whichView;
  if(view==="map"){which=m.missing[gap]??m.active[0];filter="all";localeFilter="";mapOffset=Math.floor(which/limit)*limit;}
  draw("nav-"+view);
}
function changeMode(k){
  mode=k;offset=0;selected=0;detail=k==="saved"&&m.missing.length?"gap":"row";
  if(detail==="gap")showGap(gap,false);
  else{
    const rows=listed();
    selected=Math.max(0,rows.findIndex(r=>!r.number));offset=Math.floor(selected/limit)*limit;
  }
  draw("mode-"+k);
}
function showGap(i,refresh=true){
  gap=i;detail="gap";mode="saved";view="cases";alternative=undefined;
  const id=m.missing[gap];lang=m.branches[id].locale;
  const swap=hintFor(id).swap;
  selected=swap?swap.number-1:-1;
  offset=selected<0?0:Math.floor(selected/limit)*limit;
  if(refresh){
    const id=document.activeElement?.id;
    if(["gapBack","gapNext"].includes(id))draw(id);
    else{draw("locate");reveal();}
  }
}
function openMap(id,kind="all"){
  view="map";filter=kind;localeFilter="";
  const options=filtered();
  const i=options.findIndex(b=>b.id===id);
  which=options[Math.max(0,i)]?.id??null;
  mapOffset=Math.floor(Math.max(0,i)/limit)*limit;
  draw("branch-"+which);
  if(matchMedia("(max-width:880px)").matches)reveal();
  else $("branch-"+which)?.scrollIntoView({block:"nearest"});
}
function draw(focusId){
  document.documentElement.lang=zh?"zh-CN":"en";
  document.title=zh?"PluralDeck · 翻译分支覆盖率":"PluralDeck · ICU branch coverage";
  $("close").setAttribute("aria-label",t("Close","关闭"));
  $("views").setAttribute("aria-label",t("Project views","项目视图"));
  $("views").replaceChildren(
    toggle(t("Cases","用例"),()=>jump("cases"),view==="cases","flat","nav-cases","card"),
    toggle(t("Branch map","分支图"),()=>jump("map"),view==="map","flat","nav-map","branch"),
    toggle(t("Compare","对比版本"),()=>jump("compare"),view==="compare","flat","nav-compare","compare"));
  const saveApp=glyph("save",t("Save the offline app without your data","保存离线工具，不含导入数据"),
    ()=>save("PluralDeck.html",pristine,"text/html"),"saveApp");
  const langBtn=btn(zh?"English":"中文",()=>{zh=!zh;lastResult="";draw("lang");},"flat lang","lang");
  langBtn.lang=zh?"en":"zh-CN";
  $("actions").replaceChildren(btn(t("Guide","指南"),guide,"flat help","guide","info"),langBtn,saveApp);
  const stage=$("stage");
  const link=el("a","flex","GitHub",icon("goto"));
  link.href="https://github.com/DamienHarry/pluraldeck";link.target="_blank";link.rel="noreferrer";
  $("foot").replaceChildren(span("flex",icon("lock"),t("Files stay in this tab","文件只在本页处理")),
    box("flex",view==="compare"?btn(t("How it works","对比原理"),compareHelp,"flat small","compareHelp"):
      btn(t("Replay fixtures","回放用例"),()=>$("fixtureFile").click(),"flat small","replay"),
      btn(t("Licenses","许可证"),licenses,"flat small","licenses"),link));
  if(view==="compare"){
    drawComparison();
    if(focusId)focus(focusId);
    return;
  }
  const title=view==="map"?t("Branch map","分支图"):m.missing.length?
    t("Which cases did we miss?","哪句文案还没测到？"):t("Every reachable branch is covered","可达分支都已覆盖");
  const subtitle=stateCount(m.legal,"valid state"," 种有效状态")+"   ·   "+stateCount(m.locales.length,"language"," 种语言")+"   ·   "+
    stateCount(m.keys.length,"message"," 条文案");
  const buttons=box("heroControls flex");
  const more=btn(sampleLabel(sample),samples,"ghost samples","samples","book");
  more.append(icon("down"));
  buttons.append(more,glyph("edit",t("Edit project JSON","编辑项目 JSON"),edit,"edit"),
    btn(t("Open project","打开项目"),()=>$("upload").click(),"primary","open","open"));
  $("hero").replaceChildren(box("intro",el("h1","",title),text(subtitle)),buttons);
  stage.replaceChildren();
  if(lastResult||undoStack.length||lastReplay){
    const completion=lastReplay?t("Replay verified","回放一致")+" · "+lastReplay.covered+" / "+lastReplay.reachable:lastResult;
    const bar=box("line changes",span("flex",icon("check"),completion||t("Updated","已更新")));
    if(undoStack.length)bar.append(btn(t("Undo","撤销"),undo,"flat small","undo","undo"));
    stage.append(bar);
  }
  if(sample==="scope"){
    const excluded=m.branches.find(b=>b.reason==="excluded");
    const inspect=btn(t("See the hidden branch","查看被排除的分支"),
      ()=>openMap(excluded.id,"outside"),"ghost small","seeExcluded","branch");
    const restore=btn(t("Restore 96 states","恢复 96 种状态"),()=>{
      const {exclude,...project}=m.project;
      setData(project,"locker",true,t("All 96 states restored. Saved cases unchanged.","已恢复 96 种状态，用例保持不变。"));
      focus("undo");
    },"primary small","restoreScope");
    stage.append(box("line changes scopeNote",span("",t("Ruling out 12 locker pickups hides a Polish plural.",
      "排除自助柜取书的 12 种组合后，一个波兰语复数分支也从统计里消失了。")),box("flex",inspect,restore)));
  }
  if(view==="cases")stage.append(box("columns",casePanel(),detail==="gap"&&m.missing.length?missingPanel():previewPanel()));
  else stage.append(mapView());
  const active=stage.querySelector(".mapRow[aria-pressed=true]");
  if(active){
    const list=active.parentNode;
    const rect=active.getBoundingClientRect(),panel=list.getBoundingClientRect();
    if(rect.bottom>panel.bottom||rect.top<panel.top)list.scrollTop+=rect.top-panel.top-8;
  }
  if(focusId)focus(focusId);
}

function pages(n,start,go){
  if(n<=limit)return null;
  const prev=btn(t("Previous","上页"),()=>go(start-limit),"small","prev");
  const next=btn(t("Next","下页"),()=>go(start+limit),"small","next");
  prev.disabled=start<limit;next.disabled=start+limit>=n;
  return box("line pagination",prev,span("meta",fmt(start+1)+"–"+fmt(Math.min(n,start+limit))+" / "+fmt(n)),next);
}
function overview(){
  const total=m.active.length,numHit=total-m.missing.length;
  const head=box("line",el("h2","",t("Saved coverage","已有用例覆盖率")));
  const outside=m.branches.length-total;
  if(outside){
    const b=btn(t(outside+" out of scope",outside+" 项范围外"),()=>openMap(null,"outside"),"flat small","outside");
    b.append(icon("goto"));head.append(b);
  }
  const stats=box("line stats",
    span("score",el("strong","",fmt(numHit)),span("slash","/"),span("denominator",fmt(total))),
    span("summary",t("branches reached","个分支已覆盖")));
  if(m.missing.length)stats.append(btn(t(fmt(m.missing.length)+" missed","遗漏 "+fmt(m.missing.length)+" 项"),
    ()=>showGap(0),"missChip","misses","alert"));
  else stats.append(span("badge ok",icon("check"),t("All reached","全部覆盖")));
  const track=box("track");track.setAttribute("aria-hidden","true");
  if(total<=72){
    for(const id of m.active)track.append(el("i",pd.contains(m.current,id)?"done":"left"));
  }else{
    const progress=el("progress");progress.max=total;progress.value=numHit;track.append(progress);
  }
  return box("overview",head,stats,track);
}
function casePanel(){
  const panel=box("panel cases");
  panel.append(overview());
  const tabs=box("flex segmented");
  for(const k of ["saved","append","compact"]){
    const tab=toggle(modeLabel(k),()=>changeMode(k),mode===k,"","mode-"+k);
    tab.append(span("counter",pd.choice(m,k).length));tabs.append(tab);
  }
  const deck=box("deck",tabs);
  const options=listed();
  if(mode!=="saved"){
    const plan=m.plans[mode];
    const desc=zh?"保留 "+plan.kept+" 条，新增 "+plan.fresh+" 条。覆盖全部 "+m.active.length+" 个可达分支。":
      plan.kept+" kept, "+plan.fresh+" new. Reaches all "+m.active.length+" branches.";
    deck.append(text(desc,"planInfo"));
  }
  if(!options.length){
    deck.append(text(t("No saved cases yet. Select Compact to generate a first set.","还没有用例。选择「精简」生成第一组。"),"empty"));
  }else{
    const grid=box("caseGrid");
    const header=box("caseHead caseLine",span("mono","#"));
    const names=m.names.slice(0,4);
    if(m.names.length>4)names[3]="+"+(m.names.length-3);
    for(const name of names)header.append(span("field",name));
    header.append(span("pinHead",t("Pin","锁定")));
    grid.append(header);
    for(const [j,r] of options.slice(offset,offset+limit).entries()){
      const i=offset+j,hasHint=i===selected&&detail==="gap";
      const highlight=i===selected;
      const row=box("caseLine item"+(highlight?" chosen":"")+(hasHint?" swapTarget":""));
      const open=btn("",()=>{selected=i;detail="row";draw("case-"+i);revealNarrow();},"caseBtn","case-"+i);
      open.setAttribute("aria-pressed",String(highlight));
      const note=m.names.map((name,k)=>name+" "+r.values[k]).join(", ");
      open.setAttribute("aria-description",note);
      open.append(span("sr",t("Preview case ","查看用例 ")));
      open.append(span("rowId",r.number?num(r.number):t("New","新")));
      for(const [k,name] of names.entries()){
        const overflow=m.names.length>4&&k===3;
        const val=span("field",overflow?"…":String(r.values[k]));val.dir="auto";
        if(hasHint&&hintFor(m.missing[gap]).swap?.field===k)val.classList.add("focusField");
        open.append(val);
      }
      row.append(open);
      if(r.number){
        const on=m.pins.includes(r.number);
        const b=glyph(on?"lock":"pin",(on?t("Unpin case ","解锁用例 "):t("Pin case ","锁定用例 "))+num(r.number),
          ()=>changePin(r.number),"pin-"+r.number,"pin");
        b.setAttribute("aria-pressed",String(on));row.append(b);
      }else row.append(span("added",icon("plus")));
      grid.append(row);
    }
    deck.append(grid);
    const pager=pages(options.length,offset,n=>{offset=n;selected=n;detail="row";draw("case-"+n);});
    if(pager)deck.append(pager);
  }
  const actions=box("line rowFooter");
  const why=btn(m.plans.compact.minimal?t("Why "+m.plans.compact.rows.length+" cases?","为什么最少要 "+m.plans.compact.rows.length+" 条？"):
    t("Plan bounds","查看上下界"),proof,"flat","proof","info");
  const exporter=btn(t("Export","导出"),exportsPanel,"ghost","export","save");
  actions.append(why,exporter);
  if(mode!=="saved"){
    const apply=btn(t("Use this plan","采用当前方案"),()=>{
      setData(pd.apply(m,mode),sample,true,t("Plan applied","已采用方案"));focus("undo");
    },"primary","applyPlan","check");
    apply.disabled=!m.plans[mode].fresh&&!m.plans[mode].retired.length;
    actions.insertBefore(apply,exporter);
  }
  panel.append(deck,actions);
  return panel;
}

function pathView(b){
  const trail=box("path");
  for(const node of pd.route(m,b.id)){
    if(trail.childNodes.length)trail.append(icon("right"));
    trail.append(span("crumb",span("tokenName",node.name),span("eq","="),el("b","",node.label)));
  }
  return trail;
}
function relevant(row,b){
  return pd.render(m,row,b.locale).find(x=>x.key===b.key);
}
function different(a,b){
  // Show the changed middle by whole words when there are spaces.
  const split=s=>/\s/.test(s)?s.split(/(\s+)/u):Array.from(s);
  const left=split(a),right=split(b);
  let i=0,j=0;
  while(i<Math.min(left.length,right.length)&&left[i]===right[i])i++;
  while(j<Math.min(left.length-i,right.length-i)&&left[left.length-1-j]===right[right.length-1-j])j++;
  const paint=arr=>{
    const result=el("p","rendered");
    result.dir="auto";
    const middle=arr.slice(i,arr.length-j).join("");
    result.append(arr.slice(0,i).join(""));
    if(middle)result.append(el("mark","",middle));
    if(j)result.append(arr.slice(arr.length-j).join(""));
    return result;
  };
  return [paint(left),paint(right)];
}
function slip(label,value,rendered,language,active=false){
  rendered.lang=language;
  return box("slip"+(active?" after":""),
    box("line",span("cap",label),span("pill mono",value)),rendered);
}
function missHeading(b){
  const top=box("line",
    span("status",span("dot"),t("Missed branch","遗漏分支")),
    btn("#"+num(b.id+1),()=>openMap(b.id),"flat small branchJump","locate","branch"));
  const name=languageName(b.locale);
  const title=el("h2","branchTitle",name,span("divider","/"),span("key",b.key));
  return box("gapTop",top,title,pathView(b));
}
function missingPanel(){
  const id=m.missing[gap],b=m.branches[id],{swap,complete}=hintFor(id);
  const section=box("panel inspector gap");
  section.append(missHeading(b));
  if(m.missing.length>1){
    const pager=box("gapPager line");
    const back=glyph("right",t("Previous miss","上一条遗漏"),()=>showGap((gap+m.missing.length-1)%m.missing.length),"gapBack","back");
    const next=glyph("right",t("Next miss","下一条遗漏"),()=>showGap((gap+1)%m.missing.length),"gapNext");
    pager.append(back,span("meta",(gap+1)+" / "+m.missing.length),next);section.append(pager);
  }
  if(swap){
    const k=swap.field,field=m.names[k],prior=m.saved[swap.number-1].values;
    const old=prior[k],v=alternative??swap.values[k];
    const row=swap.values.slice();row[k]=v;
    const [a,z]=different(relevant(prior,b).text,relevant(row,b).text);
    const before=slip(t("Case ","用例 ")+num(swap.number),field+" = "+old,a,b.locale);
    const after=slip(t("Suggested","建议改为"),field+" = "+v,z,b.locale,true);
    const edit=box("editBar flex",span("swapIcon",icon("right")),span("mono",String(old)),icon("right"));
    const list=swap.alternatives;
    if(list.length>1){
      const control=select(t("New value for ","新取值 ")+field,list.map((x,i)=>[i,x]),list.indexOf(v),index=>{
        alternative=list[Number(index)];draw("changeValue");
      },"changeValue");
      edit.append(control);
    }else edit.append(span("mono",String(v)));
    edit.append(span("editCaption",field));
    const gain=pd.count(swap.mask&~m.current);
    const block=box("comparison",before,edit,after);
    const note=box("explain",icon("check"),span("",t("Covers "+gain+" more. All "+pd.count(m.current)+" previously reached branches stay covered.",
      "新增覆盖 "+gain+" 个分支。此前覆盖的 "+pd.count(m.current)+" 个分支全部保留。")));
    const apply=btn(t("Update case ","修改用例 ")+num(swap.number),()=>{
      const p=pd.replace(m,id,swap,v);
      setData(p,sample,true,t("Updated case ","已修改用例 ")+num(swap.number)+" · "+field+"   "+old+" → "+v);
      focus("undo");
    },"primary","applySwap","check");
    const append=btn(t("Keep all","全部保留"),()=>changeMode("append"),"ghost","keepAll","plus");
    const compare=btn(t("Review all languages","查看各语言改动"),()=>impactDialog(id,swap,v),"small flat","impact","globe");
    section.append(block,note,box("gapActions flex",apply,append),compare);
  }else{
    const candidate=m.plans.append.rows.find(r=>pd.contains(r.mask,id));
    const line=relevant(candidate.values,b);
    const output=text(line.text,"rendered");output.dir="auto";
    section.append(box("comparison",slip(t("New case","新增用例"),b.locale,output,b.locale,true),valuesView(candidate.values)));
    const desc=!m.saved.length?t("Create a plan to cover this and every other in-scope branch.","生成一组用例，覆盖此项及其余可达分支。"):complete?t("No single edit to an unlocked case can cover this branch while keeping all earlier coverage.",
      "只改一处无法兼顾新增分支和原有覆盖。可增加用例，或查看精简方案。"):
      t("The optional one-field search stopped early. The full plan is available below.","单项替换搜索提前停止。仍可查看覆盖全部分支的方案。");
    section.append(text(desc,"explain"),box("gapActions flex",btn(t("Review compact plan","查看精简方案"),()=>changeMode("compact"),"primary","seeCompact","card"),
      btn(t("Keep all","全部保留"),()=>changeMode("append"),"ghost","keepAll","plus")));
  }
  return section;
}
function impactDialog(id,swap,value){
  const result=pd.impact(m,id,swap,value);
  const body=dialog(t("What else changes?","还有哪些变化？"));
  const field=m.names[swap.field],old=m.saved[swap.number-1].values[swap.field];
  const rows=result.changes;
  const words=rows.filter(r=>r.text).length,paths=rows.filter(r=>r.path).length;
  body.append(box("line recap",el("strong","",t("Case ","用例 ")+num(swap.number)),
    span("pill mono",field+"   "+old+" → "+value)));
  body.append(text(zh?"共检查 "+result.total+" 条文案，"+words+" 条显示文字有变化，"+paths+" 条经过了不同的分支。"+
      "同一条文案可能同时有这两种变化。":
      "Of "+result.total+" messages across languages, "+words+" change their text and "+paths+" take a different branch. A message can do both."));
  const ref=n=>"#"+num(n+1);
  const gains=box("explain steady",icon("check"),span("",t("New coverage","新增覆盖")+"   "+result.added.map(ref).join(", ")));
  body.append(gains);
  if(result.preserved.length){
    const keeps=box("evidence keeps");
    for(const {id,by} of result.preserved){
      const b=m.branches[id];
      const backup=by.slice(0,6).map(num).join(", ")+(by.length>6?" …":"");
      keeps.append(box("line",span("mono",ref(id)+"   "+b.locale+" / "+b.key),
        span("",t("Still reached by ","仍有用例覆盖  ")+backup)));
    }
    body.append(keeps);
  }
  for(const {before:a,after:b,text:wordsChanged,path} of rows){
    const head=box("line",el("strong","",languageName(b.locale)),span("key",b.key));
    const item=box("impactRow",head);
    if(path){
      const tags=ids=>ids.map(n=>"#"+num(n)).join(" · ");
      item.append(text(tags(a.branches)+" → "+tags(b.branches),"meta mono"));
    }
    if(wordsChanged){
      const [from,to]=different(a.text,b.text);
      from.lang=to.lang=b.locale;
      item.append(box("turn",span("sr",t("Before","改前")),from),
        box("turn after",span("sr",t("After","改后")),to));
    }else item.append(text(t("Visible text is unchanged.","显示文字相同。")));
    body.append(item);
  }
  body.append(btn(t("Back to suggestion","返回建议"),()=>$("modal").close(),"primary","backToGap","card"));
}

function valuesView(values){
  const group=box("fields flex");
  for(const [i,x] of values.entries()){
    const part=span("pill mono",m.names[i]+" = "+String(x));part.dir="auto";group.append(part);
  }
  return group;
}
function previewPanel(){
  const panel=box("panel inspector proofView");
  const r=listed()[selected];
  if(!r){
    panel.append(text(t("Choose a suggested plan to preview its text.","选择一个建议方案查看文案。")));
    return panel;
  }
  const selectLang=select(t("Preview language","预览语言"),m.locales.map(l=>[l,languageName(l)]),lang,
    v=>{lang=v;draw("previewLocale");},"previewLocale");
  const head=box("line",span("status neutral",icon("globe"),t("Preview","预览")),selectLang);
  panel.append(head,el("h2","branchTitle",r.number?t("Case ","用例 ")+num(r.number):t("New case","新增用例")),valuesView(r.values));
  const lines=box("renderList");
  for(const receipt of pd.render(m,r.values,lang)){
    const content=text(receipt.text,"rendered");content.dir="auto";content.lang=receipt.locale;
    const route=box("flex badges");
    for(const n of receipt.branches)route.append(btn("#"+num(n)+" "+m.branches[n-1].label,()=>openMap(n-1),"chip"));
    const message=box("renderRow",span("meta mono",receipt.key),content);
    if(receipt.branches.length)message.append(route);
    lines.append(message);
  }
  panel.append(lines);
  const go=btn(t("View branch map","查看分支图"),()=>jump("map"),"ghost","toMap","branch");
  const actions=box("flex guidance",go);
  if(m.missing.length&&mode==="saved")actions.append(btn(t("Inspect miss","查看遗漏"),()=>showGap(gap),"primary","showGap","target"));
  panel.append(actions);
  return panel;
}

function filtered(){
  return m.branches.filter(b=>(filter==="all"||filter===hitState(b))&&(!localeFilter||b.locale===localeFilter));
}
function resetMap(){
  mapOffset=0;which=filtered()[0]?.id??null;
}
function mapView(){
  const panel=box("panel map");
  const controls=box("line",el("h2","",t("Saved cases","已有用例")),
    select(t("Filter languages","筛选语言"),[["",t("All languages","全部语言")],...m.locales.map(l=>[l,languageName(l)])],
      localeFilter,v=>{localeFilter=v;resetMap();draw("mapLocale");},"mapLocale"));
  const filters=box("flex tabs");
  for(const k of ["all","missing","outside","covered"]){
    const n=m.branches.filter(b=>(!localeFilter||b.locale===localeFilter)&&(k==="all"||k===hitState(b))).length;
    filters.append(toggle(stateLabel(k)+" "+n,()=>{filter=k;resetMap();draw("filter-"+k);},k===filter,"flat","filter-"+k));
  }
  panel.append(controls,filters);
  const outputs=filtered();
  if(!outputs.length)panel.append(text(t("No matching branch in this view.","当前筛选下没有分支。"),"empty"));
  const list=box("mapList");
  for(const b of outputs.slice(mapOffset,mapOffset+limit)){
    const state=hitState(b);
    const go=toggle("",()=>{which=b.id;draw("branch-"+b.id);revealNarrow();},which===b.id,"mapRow","branch-"+b.id);
    go.append(span("mono rank","#"+num(b.id+1)),span("cell",span("locale",b.locale),span("key",b.key)),
      span("mono field",b.name+" = "+b.label),span("badge "+state,stateLabel(state)));
    list.append(go);
  }
  panel.append(list);
  const pager=pages(outputs.length,mapOffset,n=>{mapOffset=n;which=outputs[n].id;draw("branch-"+which);});
  if(pager)panel.append(pager);
  const inspector=box("panel inspector branchDetail");
  if(which===null){
    inspector.append(text(t("Select a language or change filters to inspect an option.","选择语言或切换筛选条件，查看每个选项。")));
    return box("columns mapView",panel,inspector);
  }
  const b=m.branches[which],state=hitState(b);
  inspector.append(box("line",span("badge "+state,stateLabel(state)),span("meta mono","#"+num(b.id+1)+" · "+b.type)),
    el("h2","branchTitle",languageName(b.locale),span("divider","/"),span("key",b.key)),pathView(b));
  const raw=m.messages[b.locale][b.key];
  const location=el("pre","source",raw.slice(0,b.start),el("mark","",raw.slice(b.start,b.end)),raw.slice(b.end));
  location.tabIndex=0;location.lang=b.locale;
  inspector.append(text(t("Message line ","文案行 ")+b.line+t(", column ","，列 ")+b.column,"meta"),location);
  if(!b.reachable){
    inspector.append(el("h3","",outsideTitle(b.reason)),text(outsideHint(b.reason)));
  }else{
    const matches=m.saved.filter(r=>pd.contains(r.mask,b.id));
    inspector.append(text(t(fmt(b.states)+" of "+fmt(m.legal)+" valid states can reach this branch.",
      fmt(m.legal)+" 个有效状态中有 "+fmt(b.states)+" 个能触发此分支。")));
    if(!matches.length){
      inspector.append(btn(t("Inspect suggestions","查看改法"),()=>showGap(m.missing.indexOf(b.id)),"primary","mapHint","target"));
    }else{
      const row=box("badges flex");
      for(const r of matches)row.append(btn("#"+num(r.number),()=>{
        view="cases";mode="saved";selected=r.number-1;detail="row";lang=b.locale;
        offset=Math.floor(selected/limit)*limit;draw("case-"+selected);revealNarrow();
      },"chip"));
      inspector.append(el("h3","",t("Reached in saved cases","已覆盖此项的用例")),row);
    }
  }
  inspector.append(btn(t("Back to cases","返回用例"),()=>jump("cases"),"flat return","backCases","card"));
  requestAnimationFrame(()=>{
    if(!location.isConnected)return;
    const mark=location.querySelector("mark");
    if(mark)location.scrollTop=Math.max(0,mark.getBoundingClientRect().top-location.getBoundingClientRect().top-32);
  });
  return box("columns mapView",panel,inspector);
}

function dialog(title,cls=""){
  const body=$("dialogBody");
  $("modalTitle").textContent=title;
  $("modal").className=cls;
  const fail=el("p","warning");fail.id="formError";fail.hidden=true;fail.setAttribute("role","alert");
  body.replaceChildren(fail);
  if(!$("modal").open)$("modal").showModal();
  body.scrollTop=0;
  return body;
}
function proof(){
  const body=dialog(t("How small can the plan get?","最少要测多少条？"));
  const p=m.plans.compact;
  const stat=(n,label)=>box("stat",el("strong","",n),span("",label));
  body.append(box("stats3",stat(fmt(m.legal),t("valid states","有效状态")),
    stat(fmt(m.signatures.size),t("branch patterns","分支组合")),
    stat(planRange(p),p.minimal?t("minimum cases","最少用例"):t("case bounds","数量上下界"))));
  body.append(text(t("Values are grouped only when they take the same branches and satisfy the same exclusion tests. Wording can vary within a group.",
    "只有分支相同、对排除条件的判断也相同时，才把不同取值归为一组。组内的实际显示文字仍可能不同。")));
  if(p.fixed)body.append(text(t("These calculations cover what remains after keeping the locked cases. Number locked · "+p.fixed+".",
    "已锁定 "+p.fixed+" 条，这部分保留在方案内。下列计算只考虑它们尚未覆盖的分支。")));
  if(p.witness.length){
    body.append(el("h3","",t("Mutually exclusive branches","不能同时触发的分支")));
    body.append(text(t("A state reaches at most one row below. At least "+p.witness.length+" further cases are necessary.",
      "一条用例至多覆盖下列一行。至少需要 "+p.witness.length+" 条"+(p.fixed?"额外":"")+"用例。")));
    const list=box("evidence");
    for(const id of p.witness){
      const b=m.branches[id];
      const button=btn("",()=>{$("modal").close();openMap(id);},"witness");
      button.append(span("meta mono","#"+num(id+1)+" · "+b.locale+" · "+b.key),pathView(b));list.append(button);
    }
    body.append(list);
  }
  body.append(text(p.minimal?t("The plan reaches every in-scope option in "+p.rows.length+" cases. The minimum is proven.",
    "方案用 "+p.rows.length+" 条用例覆盖每个范围内选项，已确认是最少数量。"):t("The search limit was reached. The current plan covers everything in scope. A smaller one may exist.",
    "搜索已达到上限。目前方案完整覆盖可达分支，仍可能有更小的方案。")));
  if(p.visits)body.append(text(t("The solver searched "+p.visits+" distinct remaining-coverage sets, pruning choices that cannot improve its best plan.",
    "求解器核对了 "+p.visits+" 种剩余覆盖目标组合，排除了无法改进当前方案的选择。")));
  if(!p.exact)body.append(text(t("Maximum reuse has not been proven.","尚未确认能保留的原用例数是否达到最多。")));
}

function samples(){
  const body=dialog(t("Try an example","选择示例"));
  for(const [key,desc] of [
    ["locker",t("One Polish plural is missing. Replace one quantity to keep the suite at six cases.","遗漏了波兰语的一个复数分支。改一个数量，仍然只要六条用例。")],
    ["scope",t("The same six cases score 32/32. Restore the excluded combinations to find out why.","相同的六条用例能达到 32/32。恢复被排除的组合，看看为什么。")],
    ["prints",t("Four binary controls, six messages and two languages. Why are four tests too few?","四对选项、六条文案、两种语言。为什么四条测试不够？")],
    ["invites",t("A count limit, nested rules and an excluded combination. Three different ways an option falls out of scope.","数量上限、嵌套规则和排除条件。三种不同原因让部分选项无法触发。")]]){
    const item=btn("",()=>sampleData(key),"choice","demo-"+key);
    item.append(box("",el("strong","",sampleLabel(key)),text(desc)),icon("right"));
    body.append(item);
  }
  body.append(compareExample());
  const trial=el("a","flex trialLink",t("Test two pickup screens","对照两个取书页面"),icon("goto"));
  trial.id="openTrial";trial.href=zh?"#pickup-zh":"#pickup-en";trial.target="_blank";trial.rel="noopener noreferrer";
  body.append(trial);
}
function guide(){
  if(view==="compare")return compareHelp();
  const body=dialog(t("What does a case cover?","一条用例能覆盖什么？"));
  for(const [h,p] of [
    [t("Test a screen state","测试一种页面状态"),t("One case assigns a value to each variable. PluralDeck runs the same case in every locale and message. It counts one option at one selector occurrence as one branch, even when two options have identical text.",
      "每条用例给每个变量一个值。程序用同一组值检查每种语言的每条文案。每个选择器每处出现的每个选项都单独计数，即使两段文字相同。")],
    [t("Start with your messages","换成自己的文案"),t("Use Edit project to paste a pluraldeck/1 document. Or open one JSON project. To pull selected strings out of real catalogs, choose a recipe with paths together with files named en.json, pl.json and so on.",
      "点编辑按钮，粘贴 pluraldeck/1 项目，或打开一份项目 JSON。使用现有词典时，一次选择含 paths 的配置和 en.json、pl.json 等语言文件。")],
    [t("Compare two versions","对比两个版本"),t("Use Compare to look for visible wording changes, even when every branch is covered. Try the three notification settings.",
      "选择「对比版本」，查看分支全部覆盖时仍可能出现的文字变化。可以先试三个通知开关的例子。")],
    [t("Choose a plan","选择方案"),t("Click a case to preview its text. Pin cases that must survive. Keep all adds cases. Compact minimizes the total first, then tries to reuse as many saved cases as possible. Check the bounds before replacing a large suite.",
      "点用例预览文案，可将必须保留的用例锁定。「全部保留」只增加用例。「精简」先尽量减少总数，再尽量保留原用例。大规模替换前请查看数量上下界。")],
    [t("Define the boundary","明确范围"),t("Only declared values are considered. A required other fallback may be outside the domain. ICU rules and punctuation vary by runtime. Rich tags are shown as text content. It measures branch reachability. Review translation quality, layout and real usage separately.",
      "只统计声明的取值。语法必需的 other 兜底分支可能超出范围。不同运行环境的 ICU 规则和标点可能不同。富文本标签只展示内部文字。翻译质量、排版及实际测试执行情况仍需另行检查。")],
    [t("Export carefully","检查导出内容"),t("The counts export removes all catalog strings and input names. Fixtures, plans and reports may contain private data. Keep them local. Replay checks fixture values, branches and rendered texts against the current project.",
      "统计文件不含词典内容或参数名称。用例、计划和报告可能带有敏感内容，请留在本机。回放按当前项目核对用例的输入、分支和实际渲染文字。")]
  ])body.append(el("h3","",h),text(p));
  body.append(btn(t("Edit project","编辑项目"),edit,"primary","guideEdit","edit"));
}
function licenses(){
  const d=dialog(t("Licenses","许可证"));
  d.append(el("pre","license",$("notices").content.textContent));
}
function edit(){
  const body=dialog(t("Edit project","编辑项目"),"editor");
  const field=el("textarea");
  field.id="json";field.spellcheck=false;field.setAttribute("autocapitalize","none");
  field.setAttribute("aria-label",t("Project JSON","项目 JSON"));
  field.value=pd.encode(m.project);
  const hint=text(t("Use finite lists or integer ranges in domains. Give every language the same message keys. Each row in tests is a complete input.",
    "domains 可用有限列表或整数范围。每种语言应有相同的文案键。tests 中每行都是一组完整输入。"));
  const tiny=btn(t("Simple example","最小示例"),()=>{
    field.value=pd.encode({format:"pluraldeck/1",domains:{n:[0,1,2]},messages:{
      en:{cart:"{n, plural, =0 {Empty} one {# item} other {# items}}"},
      "zh-CN":{cart:"{n, plural, =0 {空} other {# 件}}"}
    },tests:[{n:1}]});field.focus();
  },"ghost","simple");
  const run=btn(t("Check project","检查项目"),()=>{
    setData(pd.decode(field.value),"",true,t("Project updated","已更新项目"));
    focus("mode-saved");
  },"primary","run","check");
  body.append(hint,field,box("line actions",tiny,run));
}
function exportsPanel(){
  const body=dialog(t("Export files","导出文件"));
  body.append(text(t("Only Counts omits message text, keys and input values. Review other exports before sharing.",
    "仅统计文件会省略文案、键名和变量值。其他文件分享前请检查。")));
  const target=select(t("Plan to export","选择导出方案"),["saved","compact","append"].map(k=>
    [k,modeLabel(k)+" · "+pd.choice(m,k).length]),mode,()=>{},"exportPlan");
  body.append(box("line pickPlan",el("strong","",t("Fixtures and project","用例与项目")),target));
  for(const [format,label,desc] of [
    ["fixtures",t("Test fixtures","回放用例"),t("Inputs, expected text and branch numbers for the chosen plan.","所选方案的输入、预期文字和分支编号。")],
    ["project",t("Editable project","可编辑项目"),t("Messages, domains and selected cases. Reopen as a project.","文案、取值范围和所选用例。可重新打开。")],
    ["counts",t("Counts","统计"),t("Saved coverage and both plan sizes. No message text.","已有覆盖率及两种方案的数量，不含文案。")],
    ["report",t("Detailed report","审查明细"),t("Variable names, selector paths, all three case lists and scope.","变量名、选择路径、三组用例和范围信息。")]
  ]){
    const download=btn("",()=>{
      const pick=target.value;
      if(format==="project")pd.dryRun(m,pick);
      const data=pd.output(m,format,pick);
      const slug=format==="fixtures"||format==="project"?pick+"-":"";
      save("pluraldeck-"+slug+format+".json",pd.encode(data));
      announce(t("Export created","已生成导出文件"));
    },"choice","get-"+format);
    download.append(box("",el("strong","",label),text(desc)),icon("save"));
    body.append(download);
  }
}
async function readLocal(files,replay=false,fresh=()=>true){
  pd.need(files.length&&files.length<=(replay?1:pd.LIMIT.locales+1),"catalog");
  const docs=[];
  for(const file of files){
    pd.need(file.size<=(replay?pd.LIMIT.output:pd.MAX_BYTES),"size");
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(!fresh())return;
    const doc=pd.decode(bytes,{precise:files.length===1,fixture:replay});
    docs.push({file,doc,bytes});
  }
  if(docs.length===1)return docs[0].doc;
  const recipes=docs.filter(it=>it.doc?.format==="pluraldeck/1"&&Array.isArray(it.doc.paths));
  pd.need(recipes.length===1,"catalog");
  const catalogs=docs.filter(it=>it!==recipes[0]).map(({file,doc})=>{
    const match=/^([a-z0-9-]+)\.json$/i.exec(file.name);
    pd.need(match,"catalog");
    return [match[1],doc];
  });
  return pd.attach(pd.decode(recipes[0].bytes),catalogs);
}
async function readInputs(files,replay){
  if(!files.length)return;
  const ticket=++inFlight;
  const current=revision;
  const fresh=()=>ticket===inFlight&&current===revision;
  const note=$("notice");note.hidden=true;
  try{
    const project=await readLocal(files,replay,fresh);
    if(!fresh())return;
    if(replay){
      const verified=pd.replay(m,project);
      lastReplay=pd.summary(verified);lastResult="";
      draw("replay");announce(t("Fixture replay verified","用例回放一致"));return;
    }
    pd.need(pd.encode(project).length<=pd.MAX_BYTES,"size");
    setData(project,"",true,t("Local project loaded","已载入本地项目"));
  }catch(err){
    if(fresh())error(err instanceof pd.DeckError?err:new pd.DeckError("file"));
  }
}
for(const [id,replay] of [["upload",false],["fixtureFile",true]]){
  $(id).onchange=e=>{
    const files=[...e.target.files];e.target.value="";
    safely(()=>readInputs(files,replay));
  };
}
window.addEventListener("dragover",e=>{
  if(e.dataTransfer?.types.includes("Files"))e.preventDefault();
});
window.addEventListener("drop",e=>{
  if(!e.dataTransfer?.types.includes("Files"))return;
  e.preventDefault();
  if($("modal").open)return;
  if(view==="compare")safely(()=>pairEditor("empty",[...e.dataTransfer.files]));
  else safely(()=>readInputs([...e.dataTransfer.files],false));
});
$("close").onclick=()=>$("modal").close();
$("modal").onclose=()=>{if(!$("modal").open)$("dialogBody").replaceChildren();};
function demoRoute(initial=false){
  const code=location.hash.slice(1).replace(/-(?:zh|en)$/,"");
  if(!initial){
    if(!["","en","zh","locker","pickup","map","pinned","prints","scope","invites","compare","drift"].includes(code))return;
    if(code==="pickup"){location.reload();return;}
    if(/(?:#|-)zh$/.test(location.hash))zh=true;
    if(/(?:#|-)en$/.test(location.hash))zh=false;
  }
  const name=["prints","invites","scope"].includes(code)?code:"locker";
  const value=code==="pinned"?{...examples.locker,pins:[2,3]}:examples[name];
  const pair=code==="compare"||code==="drift";
  if(initial||!pair)setData(value,name,!initial);
  if(code==="map")openMap(m.missing[0]);
  if(pair){
    const prior=comparisonState&&!comparisonState.sample?comparisonState:null;
    if(code==="compare")startComparison(examples.before,examples.after,"alerts",false,prior);
    else startComparison(examples.locker,examples.scope,"drift",false,prior);
  }
}
window.addEventListener("hashchange",()=>safely(()=>demoRoute()));
safely(()=>demoRoute(true));
