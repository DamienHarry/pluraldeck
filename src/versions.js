// Version comparison has its own two projects. Switching to the branch
// map leaves them intact, just as importing a pair keeps the working deck.
let comparisonState;
const comparePage=10;
const beforeLabel=()=>t("Before","旧版"),afterLabel=()=>t("After","新版");
const sampleField=(field,short=false)=>({
  delivery:short?t("Delivery","物流"):t("Delivery updates","物流进度"),
  receipts:short?t("Receipts","收据"):t("Receipts","电子收据"),
  offers:short?t("Offers","优惠"):t("Offers","优惠消息")
}[field]);
const sampleName=key=>({shippingStatus:"delivery",purchaseProof:"receipts",promotions:"offers"}[key]);
const channel=v=>v==="email"?t("Email","邮件"):t("SMS","短信");
const compareTitle=k=>k==="restored"?t("Library pickup","图书馆取书"):k==="alerts"?t("Notifications","通知偏好"):k==="drift"?t("Library scope","取书范围"):t("Local pair","本地对比");
const rowCode=r=>r.number?t("Saved case ","用例 ")+num(r.number):t("Input ","输入 ")+num(r.id+1);
const rowName=r=>r.number?"saved-"+r.number:"input-"+r.id;
const rowLabel=r=>r.number?"#"+num(r.number):num(r.id+1);
const pairNames=side=>side==="before"?beforeLabel():afterLabel();
function localeList(d,r){
  const langs=new Set([...(r.scope==="after"?[]:d.after.locales.filter(l=>d.before.locales.includes(l))),
    ...(r.scope==="before"?[]:d.after.locales),...(r.scope==="after"?[]:d.before.locales)]);
  return [...langs];
}
function pickVersionRow(r,auto=true){
  const s=comparisonState,d=s.d;
  s.row=r;
  const locales=localeList(d,r);
  if(auto||!locales.includes(s.locale)){
    const p=d.changed.find(p=>p.bit&r.mask);
    s.locale=p?.locale||(locales.includes(s.locale)?s.locale:null)||
      (s.sample==="alerts"?"zh-CN":locales[0]);
  }
}
function startComparison(a,b,sample="",focusTab=true,previous=null){
  const d=pd.compare(a,b);
  const row=d.plan.rows[0]||d.rows.find(r=>r.mask)||d.rows.find(r=>r.scope!=="both")||d.rows[0];
  comparisonState={d,sample,filter:"all",offset:Math.floor(row.id/comparePage)*comparePage,
    suggestions:new Set(d.plan.rows.map(r=>r.id)),previous};
  pickVersionRow(row);
  if($("modal").open)$("modal").close();
  inFlight++;view="compare";
  draw(focusTab?"nav-compare":"");
}
function compareExample(){
  const item=btn("",()=>startComparison(examples.before,examples.after,"alerts"),"choice","demo-compare");
  item.append(box("",el("strong","",t("Notification settings","通知偏好")),
    text(t("Both versions cover all 18 branches. Can two tests detect three crossed switches?",
      "两个版本都是 18/18。一共三个开关，两条用例能看出它们接错了吗？"))),icon("right"));
  return item;
}

function comparisonExamples(){
  const body=dialog(t("Compare two versions","对比两个版本"));
  body.append(compareExample());
  const drift=btn("",()=>startComparison(examples.locker,examples.scope,"drift"),"choice","demo-drift");
  drift.append(box("",el("strong","",t("Narrower library scope","取书范围缩小")),
    text(t("The score improves from 32/33 to 32/32. Track the 12 inputs that disappeared.",
      "覆盖率从 32/33 升到 32/32。看看少了哪 12 种输入。"))),icon("right"));
  body.append(drift,btn(t("Use local files","使用本地文件"),()=>pairEditor("empty"),"flat","pairChoose","open"));
}

function drawComparison(){
  document.title=t("PluralDeck · Compare versions","PluralDeck · 对比版本");
  const s=comparisonState,{d,sample}=s,v=pd.deltaSummary(d);
  const fraction=side=>side.reachable?fmt(side.covered)+"/"+fmt(side.reachable):"—";
  const alert=sample==="alerts",silent=alert&&v.tests.showing===0&&d.affected>0n;
  const title=silent?t("Full coverage. Same output?","分支全覆盖，文案就一样吗？"):
    d.affected?t("What changed on screen?","哪些文案变了？"):
    d.scopeChanged?t("Which inputs still count?","对比范围变在哪里？"):t("Same text on every input","全部输入的文案都相同");
  const sub=t("Branch coverage  ","分支覆盖  ")+fraction(v.before)+" → "+fraction(v.after)+"   ·   "+
    (silent?t("Both saved tests show identical text","两条已有用例的文案都没变"):
      t(fmt(v.tests.showing)+" of "+fmt(v.tests.shared)+" shared tests show changes",
        fmt(v.tests.shared)+" 条可对比用例中，"+fmt(v.tests.showing)+" 条显示了变化"));
  const more=btn(compareTitle(sample),comparisonExamples,"ghost samples","compareSamples","book");
  more.append(icon("down"));
  const tools=box("heroControls flex",more,glyph("edit",t("Edit both projects","编辑两个版本"),
    ()=>pairEditor("both"),"editPair"),btn(t("Open two files","导入两版"),()=>pairEditor("empty"),"primary","openPair","open"));
  $("hero").replaceChildren(box("intro",el("h1","",title),text(sub)),tools);
  const stage=$("stage");
  stage.replaceChildren();
  if(d.scopeChanged){
    const changes=[
      d.onlyBefore&&t(fmt(d.onlyBefore)+" inputs removed","输入减少 "+fmt(d.onlyBefore)+" 种"),
      d.onlyAfter&&t(fmt(d.onlyAfter)+" inputs added","输入新增 "+fmt(d.onlyAfter)+" 种"),
      d.removed.length&&t(fmt(d.removed.length)+" messages removed","移除 "+fmt(d.removed.length)+" 条文案"),
      d.added.length&&t(fmt(d.added.length)+" messages added","新增 "+fmt(d.added.length)+" 条文案")
    ].filter(Boolean);
    stage.append(box("changes line deltaNotice",span("flex",icon("alert"),changes.join("  ·  ")),
      btn(t("Inspect scope","查看范围"),scopeProof,"flat small","scopeProof","goto")));
  }
  stage.append(box("columns versions",versionGrid(),versionDetail()));
}

function rowsFor(filter){
  const d=comparisonState.d;
  if(filter==="saved")return d.saved;
  if(filter==="plan")return d.plan.rows;
  if(filter==="affected")return d.rows.filter(r=>r.mask);
  if(filter==="scope")return d.rows.filter(r=>r.scope!=="both");
  return d.rows;
}
function switchList(filter,index=0){
  const s=comparisonState;
  const rows=rowsFor(filter);
  pd.need(rows[index],"stale");
  s.filter=filter;
  s.offset=Math.floor(index/comparePage)*comparePage;
  pickVersionRow(rows[index]);
  draw("deltaFilter");
}
function jumpVersion(r,locale){
  if($("modal").open)$("modal").close();
  const s=comparisonState;
  s.filter=r.number?"saved":"all";
  const i=r.number?r.number-1:r.id;
  s.offset=Math.floor(i/comparePage)*comparePage;
  pickVersionRow(r);
  if(locale&&localeList(s.d,r).includes(locale))s.locale=locale;
  draw(rowName(r));revealNarrow();
  if(!matchMedia("(max-width:880px)").matches)$(rowName(r))?.scrollIntoView({block:"nearest"});
}
function listButton(r){
  const s=comparisonState,{d,sample}=s;
  const alert=sample==="alerts",item=typeof r.number==="number"?d.rows[r.row]:r;
  const marked=!!r.number||item.saved.length>0,proposed=s.suggestions.has(item.id);
  const which=marked?t("Saved","已有"):proposed?t("Add","补测"):"";
  const button=toggle("",()=>{
    pickVersionRow(r);
    draw(rowName(r));
    announce(rowCode(r)+" · "+stateCount(pd.count(r.mask),"change"," 处变化"));
    revealNarrow();
  },s.row===r,"deltaRow"+(alert?" switches":""),rowName(r));
  button.append(span("rank mono",rowLabel(r)));
  if(alert){
    for(const v of r.values)button.append(span("via "+v,icon(v==="email"?"mail":"sms"),channel(v)));
  }else{
    const content=span("assign");
    const vars=d.names.map((name,i)=>name+"="+JSON.stringify(r.values[i]));
    content.append(span("assignValues mono",vars.join("  ")));
    if(!r.number&&item.weight>1n)content.append(span("meta",stateCount(item.weight,"input"," 种输入")));
    button.append(content);
  }
  const n=pd.count(r.mask);
  const diff=r.scope==="both"?n?String(n):"0":r.scope==="before"?beforeLabel():afterLabel();
  button.append(span("hits"+(n?" changed":""),diff),
    span("using"+(marked?" tested":proposed?" proposed":""),which||"–"));
  const input=r.values.map((v,i)=>(alert?sampleField(d.names[i]):d.names[i])+" "+(alert?channel(v):JSON.stringify(v))).join(", ");
  button.setAttribute("aria-description",[rowCode(r),input,r.scope==="both"?stateCount(n,"change"," 处变化"):diff,which].filter(Boolean).join(" · "));
  return button;
}

function versionGrid(){
  const s=comparisonState,{d,sample,offset,filter}=s,alert=sample==="alerts";
  const number=fmt(d.affected),total=fmt(d.shared);
  const head=box("deltaHead");
  const label=alert?t("Settings with changed text","文案发生变化的设置"):t("Shared inputs with changed text","共同输入中文案有变化的数量");
  const impact=box("line deltaStat",box("",
    el("h2","",label),box("score",el("strong","",number),span("slash","/"),span("",total))));
  const hidden=d.hidden.length;
  const inspect=btn(hidden?t(hidden+" unseen","遗漏 "+hidden+" 条"):t("Messages","文案明细"),
    messageProof,"badge "+(hidden?"missing":"ok"),"messageProof",hidden?"alert":"check");
  inspect.append(icon("goto"));
  impact.append(inspect);head.append(impact);
  if(alert){
    const {row}=s;
    const goal=d.changed.find(g=>g.bit&row.mask);
    const peek=btn("",reveal,"deltaPeek","deltaPeek");
    if(goal){
      const v=pd.inspectChange(d,row.values);
      const source=(model,line)=>row.values[d.names.indexOf(model.branches[line.branches[0]-1].name)];
      const a=source(d.before,v.before[goal.i]),b=source(d.after,v.after[goal.j]);
      peek.append(span("",rowCode(row)+" · "+sampleField(sampleName(goal.key),true)),
        span("flex",channel(a),icon("right"),channel(b)),icon("down"));
    }else peek.append(span("",rowCode(row)+" · "+t("Same text","两版文字相同")),icon("down"));
    head.append(peek);
  }
  const list=box("deltaList"+(alert?" demoSettings":"")),rows=rowsFor(filter);
  const grouped=d.rows.some(r=>r.weight>1n);
  const options=[["all",grouped?t("Input groups","输入分组"):t("All inputs","全部输入")],
    ["affected",t("Changed","有变化")],["saved",t("Saved cases","已有用例")],["plan",t("Suggested","建议补测")],
    ["scope",t("One side only","仅单侧有效")]].map(([k,name])=>[k,name,rowsFor(k).length]).filter(([,label,n])=>n);
  const selector=select(t("Show inputs","筛选输入"),options.map(([k,name,n])=>[k,name+" · "+fmt(n)]),
    filter,k=>switchList(k),"deltaFilter");
  const help=grouped?t("One example per group","每组显示一项示例"):t("Select a row to inspect","点击一行查看前后文字");
  list.append(box("line deltaBar",selector,span("meta",filter==="saved"?t("Actual saved values","用例实际取值"):help)));
  const labels=alert?d.names.map(k=>sampleField(k,true)):[t("Values","取值")];
  list.append(box("deltaHeadings"+(alert?" switches":""),...[ "#",...labels,t("Diff","变化"),t("Test","用例")].map(x=>span("",x))));
  for(const row of rows.slice(offset,offset+comparePage))list.append(listButton(row));
  if(rows.length>comparePage){
    const prev=glyph("right",t("Previous rows","上一组"),()=>switchList(filter,offset-comparePage),"deltaPrev","back");
    const next=glyph("right",t("Next rows","下一组"),()=>switchList(filter,offset+comparePage),"deltaNext");
    prev.disabled=offset===0;next.disabled=offset+comparePage>=rows.length;
    list.append(box("line pagination",prev,span("meta",fmt(offset+1)+"–"+fmt(Math.min(offset+comparePage,rows.length))+" / "+fmt(rows.length)),next));
  }
  const foot=box("line rowFooter",
    btn(d.plan.rows.length?t("Why "+planRange(d.plan)+" more?","为什么要补 "+planRange(d.plan)+" 条？"):t("Review changes","核对变化"),
      messageProof,"flat","whyDelta","info"),
    btn(t("Export","导出"),versionExports,"ghost","exportDelta","save"));
  return el("section","panel",head,list,foot);
}

function versionDetail(){
  const s=comparisonState,{d,row:r,sample,locale}=s;
  const v=pd.inspectChange(d,r.values);
  const item=el("section","panel inspector versionDetail");
  const inLang=localeList(d,r).map(l=>[l,languageName(l)+" · "+d.changed.filter(p=>p.locale===l&&p.bit&r.mask).length]);
  const choose=select(t("Language and changes","语言与变化数"),inLang,locale,v=>{
    s.locale=v;draw("deltaLocale");
  },"deltaLocale");
  const header=box("line",el("h2","",rowCode(r)),choose);
  item.append(header);
  const alert=sample==="alerts";
  if(alert){
    const chips=box("flex deltaChips");
    for(const [i,k] of d.names.entries())chips.append(span("via "+r.values[i],
      sampleField(k,true),span("",channel(r.values[i]))));
    item.append(chips);
  }else{
    const chips=box("flex fields");
    for(const [i,k] of d.names.entries())chips.append(span("pill",k+" = "+JSON.stringify(r.values[i])));
    item.append(chips);
    if(!r.number&&r.weight>1n)item.append(text(t("One of "+fmt(r.weight)+" inputs with the same change pattern. Text may vary. Saved means the group contains a test.",
      "这组有 "+fmt(r.weight)+" 种输入。变化的键相同，具体文字可能不同。「已有」表示组内有用例。"),"meta"));
  }
  const a=new Map(v.before.filter(x=>x.locale===locale).map(x=>[x.key,x]));
  const b=new Map(v.after.filter(x=>x.locale===locale).map(x=>[x.key,x]));
  const matched=[],diffs=[];
  const line=(side,p)=>{
    p.lang=locale;p.dir="auto";
    return box("versionLine "+side,span("edition",pairNames(side)),p);
  };
  const label=k=>alert?sampleField(sampleName(k)):k;
  const source=(side,record)=>record.branches.map(n=>d[side].branches[n-1].name).join(" → ");
  for(const key of new Set([...b.keys(),...a.keys()])){
    const left=a.get(key),right=b.get(key);
    const display=box("localeEdit");
    if(left&&right&&left.text===right.text){
      const copy=text(right.text,"unchanged");
      copy.lang=locale;copy.dir="auto";
      matched.push(box("sameRow",span("meta",label(key)),copy));continue;
    }
    const head=box("line",el("h3","",label(key)));
    display.append(head);
    if(!left||!right){
      const side=left?"before":"after";
      head.append(span("badge outside",left?t("Before only","仅旧版"):t("After only","仅新版")));
      display.append(line(side,text((left||right).text,"rendered")));
    }else{
      const [old,newer]=different(left.text,right.text);
      const x=source("before",left),y=source("after",right);
      if(x!==y)head.append(span("traceChange",span("",x||"–"),icon("right"),span("",y||"–")));
      display.append(line("before",old),line("after",newer));
    }
    diffs.push(display);
  }
  if(r.scope!=="both")item.append(text(r.scope==="before"?t("This input is no longer permitted.","这组输入在新版已不可用。"):
    t("This input was not permitted before.","这组输入在旧版不可用。"),"deltaHint"));
  if(!diffs.length)item.append(box("sameBanner flex",icon("check"),t("Same text in this language","这一语言的文字相同")));
  item.append(...diffs);
  if(matched.length){
    const same=el("details","unchangedList",el("summary","",t("Unchanged","未变化")+" · "+matched.length),...matched);
    if(!diffs.length)same.open=true;
    item.append(same);
  }
  if(diffs.length||r.scope==="both")item.append(btn(t("Input and exact text","输入与完整文字"),rawCase,"flat small rawCase","rawCase","card"));
  if(alert&&d.affected&&r.mask)item.append(text(t("In Chinese, each label reads the next switch. Choosing the same channel for all three hides the mix-up.",
    "中文版的每条文案都读取了下一个开关。三项都选同一渠道时，看不出这个错误。"),"deltaHint"));
  const actions=box("deltaActions");
  const p=d.plan;
  if(p.rows.length){
    const add=btn(t("Add "+p.rows.length+" test"+(p.rows.length===1?"":"s"),"补入 "+p.rows.length+" 条用例"),
      ()=>applyDelta(false),"primary","addTests","plus");
    if(p.rows.length+d.saved.length>pd.LIMIT.tests){
      add.disabled=true;
      actions.append(text(t("That would exceed 512 tests. Export the report instead.","补入后超过 512 条上限，请导出报告。")));
    }
    actions.append(add);
  }else if(d.affected)actions.append(box("flex allSeen",icon("check"),t("Every changed message has a test","每条变化文案都已有用例")));
  else if(!d.scopeChanged)actions.append(box("flex allSeen",icon("check"),t("Shared text and scope match","对比范围和显示文字均一致")));
  if(alert&&d.affected)actions.append(btn(t("Fix the wiring","接回正确开关"),()=>applyDelta(true),"ghost","fixDemo","undo"));
  if(sample==="drift")actions.append(btn(t("Restore the 12 inputs","恢复这 12 种输入"),()=>applyDelta(true),"primary","restoreInputs","undo"));
  if(s.previous)actions.append(btn(t("Undo","撤销"),()=>{
    comparisonState=s.previous;draw("whyDelta");announce(t("Previous pair restored","已恢复上一步"));
  },"flat","undoDelta","undo"));
  if(actions.childElementCount)item.append(actions);
  item.append(btn(t("Back to inputs","返回输入列表"),()=>{
    focus(rowName(r));$(rowName(r))?.scrollIntoView({block:"center"});
  },"flat small deltaBack","deltaBack","up"));
  return item;
}

function applyDelta(fix){
  const s=comparisonState,{d}=s;
  const result=fix?{...d.before.project,tests:d.after.project.tests}:pd.extend(d);
  const next=fix&&s.sample==="drift"?"restored":s.sample;
  startComparison(d.before.project,result,next,false,s);
  const row=comparisonState.d.rows.find(r=>r.values.every((v,i)=>v===s.row.values[i]));
  if(row)jumpVersion(row,s.locale);
  else focus("undoDelta");
  announce(fix?t("Example corrected","已修正示例"):t("Tests added. The text has not changed.","已补入用例，文案保持原样。"));
}

function rawCase(){
  const s=comparisonState,{d,row,locale}=s;
  const v=pd.inspectChange(d,row.values);
  const input=d.after.asObject(row.values);
  const data=Object.fromEntries(["before","after"].map(k=>[k,v[k].filter(x=>x.locale===locale)]));
  const body=dialog(rowCode(row)+" · "+locale);
  body.append(text(t("These texts and source paths may contain private content. Code points for invisible spacing are shown as escapes.",
    "文字与分支可能含有隐私。不可见空格等字符将用转义形式标出。")));
  const literal=x=>JSON.stringify(x,null,2).replace(/[\u007f-\u00a0\u00ad\u061c\u1680\u2000-\u200f\u2028-\u202f\u205f\u2060-\u206f\u3000\ufeff]/g,
    c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
  for(const [caption,dataSet] of [[t("Input","输入"),input],[beforeLabel(),data.before],[afterLabel(),data.after]]){
    const pre=el("pre","source",literal(dataSet));pre.tabIndex=0;
    body.append(el("h3","",caption),pre);
  }
  body.append(btn(t("Export this input","导出此输入"),()=>save("pluraldeck-input.json",pd.encode(input)),"ghost","saveOne","save"));
}
function scopeProof(){
  const {d}=comparisonState;
  const body=dialog(t("What can still be compared?","两版还能比较什么？"));
  body.append(text(t("Only inputs valid in both projects and exact matches of locale and key are compared. A missing input has no before-and-after wording.",
    "只比较两版都允许的输入、语言代码和键名完全相同的文案。某版缺少输入时，无法对比该输入的文字。")));
  for(const side of ["before","after"]){
    const rows=d.rows.filter(r=>r.scope===side);
    const list=side==="before"?d.removed:d.added;
    if(!rows.length&&!list.length)continue;
    body.append(el("h3","",side==="before"?t("Before only","仅旧版"):t("After only","仅新版")));
    if(rows.length){
      const n=side==="before"?d.onlyBefore:d.onlyAfter;
      const show=btn("",()=>jumpVersion(rows[0]),"witness","only-"+side);
      show.append(box("",el("strong","",stateCount(n,"input"," 种输入")),text(JSON.stringify(d.after.asObject(rows[0].values)),"meta mono")),icon("right"));
      body.append(show);
    }
    for(const item of list)body.append(text(item.locale+" · "+item.key,"meta mono"));
  }
}
function messageProof(){
  const {d,sample}=comparisonState;
  const p=d.plan;
  const body=dialog(t("Which messages need a test?","哪些文案还缺少用例？"));
  const stat=(n,label)=>box("stat",el("strong","",fmt(n)),span("",label));
  body.append(box("stats3",stat(d.changed.length,t("changed","有变化")),stat(d.hidden.length,t("unseen","用例未发现")),
    stat(p.rows.length,p.minimal?t("min. additions","最少补测"):t("suggested","建议补测"))));
  if(sample==="alerts"&&d.hidden.length===3){
    body.append(text(t("Three switches are compared in a cycle. With only two channels, at least two switches must match. No input exposes more than two of the three crossed labels. Two mixed settings expose all three.",
      "三个开关首尾相接，分别与下一个比较。只有邮件和短信两种渠道，至少有两个开关相同，所以一条用例至多暴露两条错接文案。两种混合设置就能让三条都出现。")));
  }else if(p.rows.length){
    body.append(text(t("One input exposes at most "+p.widest+" unseen messages. The fewest additions needed to see each changed locale and key at least once is "+planRange(p)+".",
      "同一输入最多显示 "+p.widest+" 条遗漏文案的差别。让每种语言中每个发生变化的键至少出现一次，最少要补 "+planRange(p)+" 条。")));
  }
  if(!p.minimal)body.append(text(t("The search reached its limit. The upper end is a working plan. A smaller one may exist.",
    "搜索已达上限。上界方案有效，仍可能有更小的方案。")));
  body.append(text(t("A test sees a message if the same input yields different text. This cannot tell which wording is right or guarantee a test for every variant.",
    "同一输入显示出不同文字，就算用例发现了这条文案的变化。这不能判断哪版正确，也不能保证每种变体都被测到。")));
  for(const [i,r] of p.rows.entries()){
    const show=btn("",()=>jumpVersion(r),"witness","suggest-"+i);
    const title=t("Add ","补测 ")+num(i+1)+" · "+stateCount(pd.count(r.mask),"change"," 处变化");
    show.append(box("",el("strong","",title),text(JSON.stringify(d.after.asObject(r.values)),"meta mono")),icon("right"));
    body.append(show);
  }
  if(d.changed.length)body.append(el("h3","",t("Jump to an example","查看实例")));
  if(d.scopeChanged)body.append(btn(t("Review scope separately","另查范围变化"),scopeProof,"flat","moreScope","goto"));
  for(const goal of d.changed){
    const found=goal.saved.length>0;
    const row=found?d.saved[goal.saved[0]-1]:p.rows.find(r=>r.mask&goal.bit)||goal.first;
    const go=btn("",()=>jumpVersion(row,goal.locale),"witness","changed-"+goal.id);
    go.append(box("",span("meta mono",goal.locale+" · "+goal.key),
      text(stateCount(goal.states,"input"," 种输入")+" · "+(found?t("Saved ","已有用例 ")+goal.saved.join(", "):t("Unseen","还未测到")))),
      icon("right"));
    body.append(go);
  }
}

function versionExports(){
  const {d}=comparisonState;
  const body=dialog(t("Export a comparison","导出版本对比"));
  body.append(text(t("Only counts omit names, values and rendered text. Keep the other files private.",
    "只有统计文件省略键名、取值和渲染文字。其余文件请留在本机。")));
  for(const [k,label,desc,get] of [
    ["delta",t("Counts","统计"),t("Scope, changed inputs, unseen messages and plan bounds.","对比范围、变化输入、遗漏文案和补测数量上下界。"),()=>pd.deltaSummary(d)],
    ["changes",t("Review report","变化明细"),t("First visible difference per message and the proposed inputs.","每条变化文案的首个实例和建议补测的输入。"),()=>pd.deltaReport(d)],
    ["review",t("New project with tests","补好用例的新版项目"),t("Keep saved cases and pins. Append the suggested tests.","保留已有用例和锁定项，追加建议补测的输入。"),()=>pd.extend(d)],
    ["before",t("Before","旧版项目"),t("The complete earlier screen.","旧版的完整配置。"),()=>d.before.project],
    ["after",t("After","新版项目"),t("The current version as displayed, including accepted additions.","包含在此处已采纳的用例。"),()=>d.after.project]
  ]){
    const action=btn("",()=>save("pluraldeck-"+k+".json",pd.encode(get())),"choice","get-"+k);
    action.append(box("",el("strong","",label),text(desc)),icon("save"));
    body.append(action);
  }
}
function compareHelp(){
  const body=dialog(t("What does a change mean?","怎样判断文案有变化？"));
  for(const [title,hint] of [
    [t("Compare the same input","对比相同的输入"),t("Open two pluraldeck/1 projects with the same variable names. You can also select a recipe and locale files together on each side. Use Cases for a separate single-project audit.",
      "打开两份变量名相同的 pluraldeck/1 项目。也可以为每一版同时选择 paths 配置和各语言的 JSON 文件。「用例」里的单个项目单独保留。")],
    [t("Compare what renders","查看实际文字"),t("For each shared legal input and matching locale and key, compare the plain strings exactly. The inspector shows the variables read by the selectors on that path. Tags are flattened. Layout, styling and translation intent need a human review.",
      "针对两版都允许的每组输入，按语言和键名逐字对比渲染文字。右侧显示该路径所用的选择器变量。富文本只比较内部文字。排版、样式和翻译意图需要人工核对。")],
    [t("Read the counts","读懂统计"),t("Each input counts once even if several messages change. Each locale and key counts once even if many inputs change it. Large groups share a change pattern. Select Saved cases for their actual strings.",
      "每组输入只计一次，即使多条文案有变动。每种语言的每个键也只计一次，即使多种输入都会改变它。大分组内有相同的变化模式，选「已有用例」可查看这些用例的实际文字。")],
    [t("Add tests, then review","先补用例，再判断对错"),t("A new saved case exposes a change when it shows two different strings. Suggested additions expose each unseen message at least once. Adding cases never edits translations. Check the expected text before accepting it.",
      "新版保存的用例在两版显示出不同文字，便算发现变化。补测建议能让每条遗漏文案至少出现一次。增加用例不会修改译文，请人工确认正确结果。")]
  ])body.append(el("h3","",title),text(hint));
  body.append(compareExample());
}

function pairEditor(mode,dropped=[]){
  const {d}=comparisonState;
  const body=dialog(t("Compare projects","对比项目"),"editor pairEditor");
  const fields=box("pairFields");
  const begin=btn(t("Compare text","对比文字"),()=>{
    const parse=side=>{
      try{return pd.decode($(side+"Text").value);}
      catch(err){
        if(err instanceof pd.DeckError)throw new pd.DeckError(err.code,{...err.context,side});
        throw err;
      }
    };
    startComparison(parse("before"),parse("after"));
  },"primary","runPair","compare");
  const tickets={before:0,after:0};
  const busy=new Set();
  const controls=[];
  const lock=()=>{
    begin.disabled=!!busy.size;
    for(const node of controls)node.disabled=!!busy.size;
  };
  const loaders={};
  for(const side of ["before","after"]){
    const area=el("textarea");
    area.id=side+"Text";area.spellcheck=false;
    area.setAttribute("aria-label",pairNames(side)+" JSON");
    if(mode==="both")area.value=pd.encode(d[side].project);
    if(mode==="active"&&side==="before")area.value=pd.encode(m.project);
    area.placeholder=t("Paste a project here…","在这里粘贴项目…");
    const file=el("input");
    file.type="file";file.id=side+"Files";file.multiple=true;
    file.accept=".json,application/json";file.hidden=true;
    const load=async files=>{
      if(!files.length)return;
      const ticket=++tickets[side];
      const fresh=()=>ticket===tickets[side]&&area.isConnected&&$("modal").open;
      area.value="";area.readOnly=true;busy.add(side);lock();
      try{
        const project=await readLocal(files,false,fresh);
        if(fresh())area.value=pd.encode(project);
      }catch(err){
        if(fresh())throw err instanceof pd.DeckError?new pd.DeckError(err.code,{...err.context,side}):
          new pd.DeckError("file",{side});
      }finally{
        if(fresh()){area.readOnly=false;busy.delete(side);lock();}
      }
    };
    loaders[side]=load;
    file.onchange=()=>{
      const files=[...file.files];file.value="";
      safely(()=>load(files));
    };
    const open=btn(t("Choose files","选择文件"),()=>file.click(),"ghost small","pick-"+side,"open");
    const use=btn(t("Use Cases project","使用「用例」中的项目"),()=>{
      area.value=pd.encode(m.project);
    },"flat small","active-"+side);
    controls.push(use);
    const target=box("pairField",box("line",el("h3","",pairNames(side)),open),file,area,use);
    target.ondrop=e=>{
      if(e.dataTransfer?.files.length){
        e.preventDefault();e.stopPropagation();
        safely(()=>load([...e.dataTransfer.files]));
      }
    };
    fields.append(target);
  }
  const flip=btn(t("Swap versions","交换两版"),()=>{
    const a=$("beforeText"),b=$("afterText");
    [a.value,b.value]=[b.value,a.value];
  },"flat","flipPair","compare");
  controls.push(flip);
  body.append(text(t("Use the same variable names on both sides. Choose one project per side, or a recipe together with its locale files. Each file stays on this device.",
    "两版请使用相同的变量名。每侧选一份项目，也可以同时选一份配置和对应的各语言文件。文件只在本页处理。")),fields,box("line actions",flip,begin));
  if(dropped.length){
    const options=box("flex");
    for(const side of ["before","after"])options.append(btn(t("Load drop as ","拖入文件放到")+pairNames(side),()=>{
      options.remove();return loaders[side](dropped);
    },"ghost small","drop-"+side));
    body.prepend(options);
  }
}
