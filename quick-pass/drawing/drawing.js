(() => {
  "use strict";
  const root = document.getElementById("micro-drawing-library");
  const picker = root.querySelector("select");
  const area = root.querySelector(".graph-sheet");
  const svg = root.querySelector(".micro-graph");
  const previous = root.querySelector("[data-previous]");
  const next = root.querySelector("[data-next]");
  const status = root.querySelector("output");
  const groups = new Map();
  const charts = new Map();
  const add = (group, id, title, axes, extent, steps) => {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push([id, title]);
    charts.set(id, { title, axes, extent, steps });
  };
  const ground = ["P", "Q"];
  const marketExtent = [80,108];
  const D = q => 100 - q;
  const S = q => 20 + q;
  const S20 = q => S(q) + 20;
  const D20 = q => D(q) + 20;
  const marketLines = g => {
    g.curve(D,0,75,"a","D");
    g.curve(S,0,75,"b","S");
  };
  const marketPoint = (g, old = false) => g.point([40,60],old ? "E₀" : "E",old ? "Q₀" : "Q*", old ? "P₀" : "P*");

  const ppf = q => 75 - .012*q*q;
  const betterPPF = q => 92 - .012*q*q;
  add("基础与供需","ppf","生产可能性边界",["Y","X"],[94,105],[
    ["用两种产品的产量画出生产可能性边界",g => {
      g.curve(ppf,0,Math.sqrt(75/.012),"a","");
      g.label([13,ppf(13)],"PPF",4,-8);
    }],
    ["边界上有效率，边界内可达，边界外当前不可达",g => {
      g.point([53,ppf(53)],"有效","", "", {dx:-7,dy:-4,anchor:"end"});
      g.point([25,31],"低效","", "", {dx:-7,dy:5,anchor:"end"});
      g.point([46,88],"当前不可达");
    }],
    ["技术进步可能使边界外移",g => g.curve(betterPPF,0,Math.sqrt(92/.012),"c changed","PPF′",{dx:5,dy:-6})],
  ]);
  add("基础与供需","shift","供求变动与新均衡",ground,marketExtent,[
    ["画向下的需求 D 和向上的供给 S",marketLines],
    ["找到原交点，把价格和数量投影到两轴",g => marketPoint(g,true)],
    ["需求增加，画出整条右移的 D₁",g => g.curve(D20,13,75,"a changed","D₁")],
    ["新交点沿 S 向右上，价格和数量都上升",g => g.point([50,70],"E₁","Q₁","P₁")],
  ]);
  add("基础与供需","elastic","弹性与总收益",ground,marketExtent,[
    ["画需求曲线，在同一条曲线上比较两个价格",g => g.curve(D,0,75,"a","D")],
    ["原价格乘原销量，画出原总收益矩形",g => {
      g.point([20,80],"A","Q₀","P₀");
      g.line([0,80],[20,80],"a"); g.line([20,80],[20,0],"a");
    }],
    ["降价后沿 D 移到 B，销量增加",g => g.point([36,64],"B","Q₁","P₁")],
    ["比较少收与多收，本例多收面积较大",g => {
      g.region([[0,64],[20,64],[20,80],[0,80]],"fill-c");
      g.region([[20,0],[36,0],[36,64],[20,64]],"fill-a");
      g.label([10,72],"少收",0,4,"middle"); g.label([28,26],"多收",0,4,"middle");
    }],
  ]);
  add("福利与政策","surplus","消费者剩余与生产者剩余",ground,marketExtent,[
    ["先画 D、S 和均衡交点",g => { marketLines(g); marketPoint(g); }],
    ["在成交量内，给需求线下、价格线上方涂色",g => {
      g.region([[0,60],[40,60],[0,100]],"fill-a"); g.label([10,76],"CS",0,4);
    }],
    ["在成交量内，给价格线下、供给线上方涂色",g => {
      g.region([[0,20],[40,60],[0,60]],"fill-b"); g.label([10,45],"PS",0,4);
    }],
  ]);
  function priceControl(maximum) {
    const p = maximum ? 50 : 72;
    const supplyQ = p-20, demandQ = 100-p;
    return [
      ["先画自由市场的均衡",g => { marketLines(g); marketPoint(g); }],
      [maximum ? "有约束力的最高价画在均衡价下方" : "有约束力的最低价画在均衡价上方",g => {
        g.level(p,maximum ? "限价" : "底价"); g.yTick(p,maximum ? "50" : "72");
      }],
      [maximum ? "同价读两量，需求量减供给量是短缺" : "同价读两量，供给量减需求量是过剩",g => {
        g.point([supplyQ,p],"","Qₛ"); g.point([demandQ,p],"","Qᴅ");
        g.gap(Math.min(supplyQ,demandQ),Math.max(supplyQ,demandQ),maximum ? "短缺" : "过剩");
      }],
    ];
  }
  add("福利与政策","ceiling","最高限价与短缺",ground,marketExtent,priceControl(true));
  add("福利与政策","floor","最低限价与过剩",ground,marketExtent,priceControl(false));
  add("福利与政策","tax","从量税、税负与无谓损失",ground,marketExtent,[
    ["画税前均衡，留下原价与原成交量",g => { marketLines(g); marketPoint(g,true); }],
    ["以买方价计，把供给线上移一个税额",g => g.curve(S20,0,63,"b changed","S + t")],
    ["在同一成交量标买方价和卖方实收，竖差是税",g => {
      g.line([30,50],[30,70],"c"); g.point([30,70],"","Qₜ","Pᵦ"); g.point([30,50],"","","Pₛ");
      g.label([30,60],"t",-8,4,"end");
    }],
    ["矩形是税收，交易减少对应的三角形是无谓损失",g => {
      g.region([[0,50],[30,50],[30,70],[0,70]],"fill-b");
      g.region([[30,50],[30,70],[40,60]],"fill-c");
      g.label([9,60],"税收",0,5,"middle"); g.leader([36,60],[45,16],"DWL");
    }],
  ]);
  add("福利与政策","tariff","小国进口与关税",ground,marketExtent,[
    ["先画国内供需和封闭均衡",g => {
      marketLines(g); g.point([40,60],"E","","P₀");
    }],
    ["世界价低于封闭均衡价，横差为自由进口量",g => {
      g.level(40,"世界价","c changed",63);
      g.point([20,40],"","Qₛ₀"); g.point([60,40],"","Qᴅ₀");
    }],
    ["画加税后的较高价格，两个交点向中间收缩",g => {
      g.level(52,"加税后","c",63);
      g.point([32,52],"","Qₛ₁"); g.point([48,52],"","Qᴅ₁");
    }],
    ["中间矩形是关税收入，两侧三角是无谓损失",g => {
      g.region([[32,40],[48,40],[48,52],[32,52]],"fill-b");
      g.region([[20,40],[32,40],[32,52]],"fill-c"); g.region([[48,40],[60,40],[48,52]],"fill-c");
      g.label([40,46],"税收",0,5,"middle");
    }],
  ]);
  add("市场失灵","negative","生产负外部性与矫正税",ground,marketExtent,[
    ["画私人边际成本 MPC 与边际收益 MB，定市场量",g => {
      g.curve(D,0,74,"a","MB"); g.curve(S,0,74,"b","MPC"); g.point([40,60],"","Qₘ");
    }],
    ["加上外部成本，社会边际成本 MSC 在上方",g => g.curve(S20,0,63,"b changed","MSC")],
    ["用社会成本交收益得到有效量，在有效量标矫正税",g => {
      g.point([30,70],"","Q*");
      g.line([30,50],[30,70],"c");
      g.label([30,60],"矫正税",-7,4,"end");
    }],
    ["市场生产过多，画出社会成本超过收益的部分",g => {
      g.region([[30,70],[40,80],[40,60]],"fill-c");
      g.leader([37,70],[53,75],"DWL");
    }],
  ]);
  add("市场失灵","positive","消费正外部性与补贴",ground,marketExtent,[
    ["画私人边际收益 MPB 和边际成本 MC，定市场量",g => {
      g.curve(D,0,74,"a","MPB"); g.curve(S,0,74,"b","MC"); g.point([40,60],"","Qₘ");
    }],
    ["加上外部收益，社会边际收益 MSB 在上方",g => g.curve(D20,13,74,"a changed","MSB")],
    ["用社会收益交成本得到有效量，在有效量标补贴",g => {
      g.point([50,70],"","Q*");
      g.line([50,50],[50,70],"c");
      g.label([50,56],"补贴",7,5);
    }],
    ["市场消费过少，画出未实现的社会净收益",g => {
      g.region([[40,60],[40,80],[50,70]],"fill-c");
      g.leader([43,70],[51,84],"DWL");
    }],
  ]);

  const budget = q => 80-q;
  add("消费者选择","budget","预算线的平移与旋转",["Y","X"],[132,111],[
    ["先找两轴截距，连成原预算线",g => {
      g.curve(budget,0,80,"a","B₀",{dx:6,dy:-5});
      g.yTick(80,"80"); g.xTick(80,"80");
    }],
    ["只增加收入，两截距同方向移动，预算线平行外移",g => {
      g.curve(q => 100-q,0,100,"b changed","Bᵢ",{dx:6,dy:-5});
      g.yTick(100,"100"); g.xTick(100,"100");
    }],
    ["从原线比较，若只降低 X 的价格，绕原纵截距旋转",g => {
      g.curve(q => 80-2*q/3,0,120,"c changed","Bₓ",{dx:6,dy:-5});
      g.xTick(120,"120");
    }],
  ]);
  add("消费者选择","consumer","预算线与消费者最优",["Y","X"],[87,102],[
    ["画预算线，两条截距代表只买一种商品的上限",g => {
      g.curve(budget,0,80,"a","B",{dx:7,dy:-4});
    }],
    ["画凸向原点的无差异曲线，向右上效用更高",g => {
      [[960,"I₁"],[1600,"I₂"],[2300,"I₃"]].forEach(([u,name]) =>
        g.curve(q => u/q,10,77,"b",name));
    }],
    ["找到预算内可达的最高曲线，内点最优为切点",g => g.point([40,40],"E","X*","Y*")],
  ]);

  const AVC = q => 22-.64*q+.01*q*q;
  const ATC = q => AVC(q)+900/q;
  const MC = q => 22-1.28*q+.03*q*q;
  const costExtent = [80,94];
  const costLines = g => {
    g.curve(AVC,0,70,"a","AVC");
    g.curve(ATC,14,70,"b","ATC");
    g.curve(MC,0,70,"c","MC");
  };
  add("成本与生产","cost","AVC、ATC、MC 成本曲线",["成本","Q"],costExtent,[
    ["先画两条 U 形平均成本曲线，ATC 在 AVC 上方",g => {
      g.curve(AVC,0,70,"a","AVC"); g.curve(ATC,14,70,"b","ATC");
    }],
    ["画 MC，使它穿过两条平均成本曲线的最低点",g => g.curve(MC,0,70,"c","MC")],
    ["A 是 AVC 最低点，B 是 ATC 最低点",g => {
      g.point([32,AVC(32)],"A");
      g.point([50,ATC(50)],"B");
    }],
  ]);
  const firmQ = (1.28+Math.sqrt(1.28**2+4*.03*(55-22)))/.06;
  add("成本与生产","firm","完全竞争厂商定产量与利润",["P / C","Q"],costExtent,[
    ["画厂商成本曲线，市场价格将作为水平线",costLines],
    ["在 MC 上升段与价格的交点确定产量",g => {
      g.level(55,"P = MR","a changed",68);
      g.point([firmQ,55],"","Q*","P");
    }],
    ["同一产量回读 ATC，用价费差和产量画利润矩形",g => {
      const cost = ATC(firmQ);
      g.region([[0,cost],[firmQ,cost],[firmQ,55],[0,55]],"fill-a");
      g.point([firmQ,cost],"","","ATC");
      g.label([firmQ*.22,(cost+55)/2],"经济利润",0,5,"middle");
    }],
  ]);

  const monoMC = () => 24;
  add("市场结构","monopoly","垄断定价、产量与无谓损失",["P","Q"],[86,110],[
    ["先画向下的 D，MR 从同一纵截距出发且更陡",g => {
      g.curve(D,0,80,"a","D"); g.curve(q => 100-2*q,0,50,"c","MR",{dx:5,dy:-5});
    }],
    ["画 MC，在 MR 与 MC 相交处确定垄断产量",g => {
      g.curve(monoMC,0,80,"b","");
      g.label([7,24],"MC",0,-7); g.point([38,24],"","Qₘ");
    }],
    ["从垄断产量向上找到 D，再向左读垄断价格",g => {
      g.line([38,24],[38,62],"guide");
      g.point([38,62],"","","Pₘ");
    }],
    ["竞争量由 D 与 MC 决定，二者之间是少交易的损失",g => {
      g.point([76,24],"","Qc","Pc");
      g.region([[38,24],[38,62],[76,24]],"fill-c");
      g.label([51,34],"DWL",0,4,"middle");
    }],
  ]);

  const mcDemand = q => 80-.5*q;
  const mcRevenue = q => 80-q;
  const mcCost = q => 6.2+.64*q;
  const mcAverage = q => 6.2+.32*q+1660.5/q;
  const minimumATC = Math.sqrt(1660.5/.32);
  add("市场结构","monopolistic","垄断竞争的长期均衡",["P / C","Q"],[95,103],[
    ["先画厂商的 D、MR 和 MC",g => {
      g.curve(mcDemand,0,88,"a","D"); g.curve(mcRevenue,0,78,"c","MR");
      g.curve(mcCost,0,88,"b","MC");
    }],
    ["用 MR 与 MC 的交点定产量，再回 D 读价格",g => {
      g.point([45,35],"","Q*");
      g.line([45,35],[45,57.5],"guide");
      g.point([45,57.5],"","","P*");
    }],
    ["长期需求线与 ATC 相切，价格等于平均总成本",g => {
      g.curve(mcAverage,19,88,"d","ATC");
      g.label([45,57.5],"切点",7,-9);
    }],
    ["比较最低 ATC 的产量，长期均衡产量更小",g =>
      g.point([minimumATC,mcAverage(minimumATC)],"","Qmin")],
  ]);
  add("劳动市场","labor","竞争用工与劳动独买",["W","L"],[82,109],[
    ["先画劳动供给 S 和劳动边际产值 VMP",g => {
      g.curve(D,0,75,"a","VMP"); g.curve(S,0,75,"b","S");
    }],
    ["竞争工资和就业由 S 与 VMP 的交点决定",g => g.point([40,60],"","Lc","Wc")],
    ["加入独买方的边际用工成本 MFC，它在供给线上方",g =>
      g.curve(q => 20+2*q,0,42,"c changed","MFC")],
    ["用 MFC 与 VMP 定雇佣量，再向下取供给线上的工资",g => {
      const q=80/3;
      g.point([q,D(q)],"","Lₘ"); g.point([q,S(q)],"","","Wₘ");
      g.line([q,S(q)],[q,D(q)],"c");
    }],
  ]);

  function plot(width, height, chart) {
    const [xMax,yMax] = chart.extent;
    const left = 45, right = width - 36, top = 23, bottom = height - 49;
    const x = value => left + value / xMax * (right-left);
    const y = value => bottom - value / yMax * (bottom-top);
    const at = ([u,v]) => [x(u), y(v)];
    const escape = value => String(value).replace(/[&<>"]/g, c =>
      ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
    const layers = { fill:[], axis:[], guides:[], paths:[], labels:[] };
    function pixelLine([x1,y1],[x2,y2],kind,layer) {
      layers[layer].push('<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" class="'+kind+'"/>');
    }
    function pixelText(px,py,value,anchor="start") {
      layers.labels.push('<text x="'+px+'" y="'+py+'" text-anchor="'+anchor+'">'+escape(value)+'</text>');
    }
    function label(position,value,dx=0,dy=0,anchor="start") {
      const [px,py] = at(position);
      pixelText(px+dx,py+dy,value,anchor);
    }
    function line(from,to,kind="guide") {
      pixelLine(at(from),at(to),kind,kind==="guide" ? "guides" : "paths");
    }
    function curve(fn,start,end,kind,name,options={}) {
      const samples = 48;
      const pairs = Array.from({length:samples+1},(_,i) => {
        const q = start+(end-start)*i/samples;
        return [q,fn(q)];
      }).filter(([,p]) => p >= 0 && p <= yMax);
      if (!pairs.length) return;
      const points = pairs.map(pair => at(pair).join(",")).join(" ");
      layers.paths.push('<polyline fill="none" class="'+kind+'" points="'+points+'"/>');
      if (name) label(pairs[pairs.length-1],name,options.dx ?? 6,options.dy ?? 4,options.anchor ?? "start");
    }
    const xTick = (q,text) => pixelText(x(q),bottom+20,text,"middle");
    const yTick = (p,text) => pixelText(left-8,y(p)+4,text,"end");
    function point([q,p], name="", qName="", pName="", options={}) {
      if (qName) {
        line([q,p],[q,0]); xTick(q,qName);
      }
      if (pName) {
        line([q,p],[0,p]); yTick(p,pName);
      }
      layers.labels.push('<circle cx="'+x(q)+'" cy="'+y(p)+'" r="3.7" fill="currentColor"/>');
      if (name) label([q,p],name,options.dx ?? 7,options.dy ?? -7,options.anchor ?? "start");
    }
    function region(points,kind) {
      layers.fill.push('<polygon class="'+kind+'" points="'+points.map(pair => at(pair).join(",")).join(" ")+'"/>');
    }
    function level(p,name,kind="c changed",end=xMax-12) {
      line([0,p],[end,p],kind);
      if (name) label([end,p],name,5,4);
    }
    function gap(lo,hi,name) {
      const py = bottom+28;
      pixelLine([x(lo),py],[x(hi),py],"c","paths");
      pixelLine([x(lo),py-3],[x(lo),py+3],"c","paths");
      pixelLine([x(hi),py-3],[x(hi),py+3],"c","paths");
      pixelText(x((lo+hi)/2),py+16,name,"middle");
    }
    pixelLine([left,bottom],[right+7,bottom],"axis","axis");
    pixelLine([left,bottom],[left,top-4],"axis","axis");
    layers.axis.push('<polygon fill="currentColor" points="'+(right+8)+','+bottom+' '+(right+2)+','+
      (bottom-3)+' '+(right+2)+','+(bottom+3)+'"/>');
    layers.axis.push('<polygon fill="currentColor" points="'+left+','+(top-5)+' '+(left-3)+','+
      (top+2)+' '+(left+3)+','+(top+2)+'"/>');
    pixelText(left-9,top+4,chart.axes[0],"end");
    pixelText(right+12,bottom+5,chart.axes[1]);
    return {
      line, curve, point, label, region, level, gap, xTick, yTick,
      leader: (from,to,name) => { line(from,to); label(to,name,4,4); },
      markup: () => Object.values(layers).flat().join(""),
    };
  }

  for (const [group, entries] of groups) {
    const options = document.createElement("optgroup");
    options.label = group;
    entries.forEach(([id,title]) => options.append(new Option(title,id)));
    picker.append(options);
  }
  let selected = "shift", step = 0, currentWidth = 0;
  let lastUrlUpdate = -Infinity;
  let pendingUrlUpdate;
  picker.disabled = false;
  next.disabled = false;
  function readLocation() {
    const params = new URLSearchParams(location.search);
    const id = params.get("diagram");
    const page = Number(params.get("step")) || 1;
    const chart = charts.get(id);
    selected = chart ? id : "shift";
    const lastStep = charts.get(selected).steps.length + 1;
    step = (chart || id === null) && Number.isInteger(page)
      ? Math.max(0, Math.min(lastStep - 1, page - 1)) : 0;
  }

  function render() {
    const chart = charts.get(selected);
    const width = Math.floor(svg.getBoundingClientRect().width);
    if (width <= 1) return;
    currentWidth = width;
    const height = Math.max(274, Math.min(360,Math.round(width*.54)));
    svg.setAttribute("width",width);
    svg.setAttribute("height",height);
    svg.setAttribute("viewBox",[0,0,width,height].join(" "));
    const visual = plot(width,height,chart);
    chart.steps.slice(0,step).forEach(([,draw]) => draw(visual));
    const detail = (step ? chart.steps[step-1][0] : "先写两条坐标轴") + " · " + (step+1) + "/" + (chart.steps.length+1);
    svg.setAttribute("aria-label",chart.title+"。"+detail);
    svg.innerHTML = visual.markup();
    picker.value = selected;
    status.textContent = detail;
    previous.disabled = step===0;
    next.textContent = step===chart.steps.length ? "从头再画" : "下一笔";
  }
  function updateUrl() {
    const url = new URL(location.href);
    if (selected === "shift") url.searchParams.delete("diagram");
    else url.searchParams.set("diagram", selected);
    if (step === 0) url.searchParams.delete("step");
    else url.searchParams.set("step", step + 1);
    if (url.href === location.href) return;
    lastUrlUpdate = performance.now();
    try {
      history.replaceState(history.state, "", url);
    } catch (error) {
      if (error.name !== "SecurityError") throw error;
    }
  }

  function change() {
    render();
    // Coalesce rapid clicks to stay below WebKit's history update limit.
    clearTimeout(pendingUrlUpdate);
    const delay = 350 - (performance.now() - lastUrlUpdate);
    if (delay > 0) pendingUrlUpdate = setTimeout(updateUrl, delay);
    else updateUrl();
  }
  picker.addEventListener("change",() => { selected = picker.value; step=0; change(); });
  previous.addEventListener("click",() => { if (step>0) { step-=1; change(); } });
  next.addEventListener("click",() => { step=(step+1)%(charts.get(selected).steps.length+1); change(); });
  window.addEventListener("popstate", () => {
    clearTimeout(pendingUrlUpdate);
    readLocation();
    render();
  });
  readLocation();
  render();
  let resizeFrame;
  new ResizeObserver(entries => {
    if (Math.floor(entries[0].contentRect.width) === currentWidth) return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
  }).observe(area);
})();
