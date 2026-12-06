(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const panel = get('graphs');
  const canvas = get('market-chart');
  const ctx = canvas.getContext('2d');
  const scenarioSelect = get('graph-scenario');
  const policySelect = get('graph-policy');

  const scenarios = {
    'move-d': {curve: 'D', text: '奶茶自身从 7 元涨到 9 元。沿原需求线从 A 走到 B，需求量从 5 杯减到 3 杯。'},
    'move-s': {curve: 'S', text: '奶茶自身从 7 元涨到 9 元。沿原供给线从 A 走到 B，供给量从 5 杯增到 7 杯。'},
    'd-right': {d: 15, s: 2, text: '节假日顾客变多，同一杯价下愿买的量变多，需求 D 右移。'},
    'd-left': {d: 9, s: 2, text: '收入下降，对正常品的购买意愿降低，同一杯价下愿买的量变少，需求 D 左移。'},
    's-right': {d: 12, s: -1, text: '原材料降价，同一杯价下企业愿卖得更多，供给 S 右移。'},
    's-left': {d: 12, s: 5, text: '原材料涨价，同一杯价下企业愿卖得更少，供给 S 左移。'},
    both: {d: 15, s: -1, text: '顾客变多使 D 右移，原料变便宜使 S 右移。两条曲线可以同时移动。'},
  };
  const policies = {
    base: {q: 5, pb: 7, ps: 7, cs: 12.5, psValue: 12.5},
    tax: {q: 3, pb: 9, ps: 5, cs: 4.5, psValue: 4.5},
    cap: {q: 3, pb: 5, ps: 5, cs: 16.5, psValue: 4.5},
  };
  const color = {
    d: '#67e4ee', s: '#ffbf86', axis: '#afc4da', text: '#e9f5ff',
    grid: 'rgba(175, 199, 222, .15)', guide: '#7d9ab5', oldD: '#5d9bac', oldS: '#b59177',
    cs: 'rgba(89, 216, 232, .32)', ps: 'rgba(255, 183, 113, .31)',
    tax: 'rgba(167, 147, 241, .32)', loss: 'rgba(240, 117, 144, .35)',
    policy: '#d2b6ff', light: '#edf9ff', halo: '#0b1729',
  };
  const drawText = [
    ['先写轴和单位','横轴 Q 是数量，例如杯数。纵轴 P 是价格，例如元/杯。每遇到一个价格，就从纵轴水平向右找交点。'],
    ['需求线 D 向右下','价格越高，通常买家愿买的量越少。例中 P = 4 时 Qd = 8，P = 8 时 Qd = 4，找 (8,4) 和 (4,8) 两点相连。'],
    ['供给线 S 向右上','价格越高，通常企业愿卖的量越多。例中 P = 4 时 Qs = 2，P = 8 时 Qs = 6，找 (2,4) 和 (6,8) 两点相连。'],
    ['交点 E 就是市场均衡','需求是 Qd = 12 − P，供给是 Qs = P − 2。令 Qd = Qs，得到 P = 7、Q = 5。在交点画两条虚线，向左读价，向下读量。'],
  ];
  let mode = 'draw', step = 1, compare = 'fixed', area = 'all';
  let box;
  const maxQ = 12.2, maxP = 14.5;
  const x = q => box.left + q / maxQ * (box.right - box.left);
  const y = p => box.bottom - p / maxP * (box.bottom - box.top);

  function segment(q0,p0,q1,p1,ink,width=2,dashes=[]) {
    ctx.beginPath();
    ctx.moveTo(x(q0),y(p0));
    ctx.lineTo(x(q1),y(p1));
    ctx.strokeStyle=ink;
    ctx.lineWidth=width;
    ctx.setLineDash(dashes);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function label(value,q,p,{dx=0,dy=0,align='center',ink=color.text,small=false}={}) {
    ctx.textAlign=align;
    ctx.textBaseline='middle';
    ctx.font=(small?'12px ':'600 13px ')+'system-ui, sans-serif';
    ctx.lineWidth=3.5;
    ctx.strokeStyle=color.halo;
    ctx.strokeText(value,x(q)+dx,y(p)+dy);
    ctx.fillStyle=ink;
    ctx.fillText(value,x(q)+dx,y(p)+dy);
  }
  function curve(intercept, side, old=false, name=side) {
    const up=side==='S';
    const slope=up?1:-1;
    const ink=up?(old?color.oldS:color.s):(old?color.oldD:color.d);
    const q0=Math.max(0,up?-intercept:intercept-maxP);
    const q1=Math.min(maxQ,up?maxP-intercept:intercept);
    segment(q0,intercept+slope*q0,q1,intercept+slope*q1,ink,old?1.5:2.4,old?[6,5]:[]);
    if (!old) {
      const at=Math.min(10.6,up?13.0-intercept:intercept-1.7);
      label(name,at,intercept+slope*at,{dx:7,dy:up?-9:9,ink,align:'left'});
    }
  }
  function dot(q,p,ink=color.light,size=4) {
    ctx.beginPath();
    ctx.arc(x(q),y(p),size,0,Math.PI*2);
    ctx.fillStyle=ink;ctx.fill();
    ctx.strokeStyle=color.light;ctx.lineWidth=1;ctx.stroke();
  }
  function polygon(points,ink) {
    ctx.beginPath();
    points.forEach(([q,p],i) => {
      if(i===0) ctx.moveTo(x(q),y(p));
      else ctx.lineTo(x(q),y(p));
    });
    ctx.closePath();
    ctx.fillStyle=ink;
    ctx.fill();
  }
  function xGuide(q,p,name=String(q)) {
    segment(q,0,q,p,color.guide,1,[4,4]);
    label(name,q,0,{dy:15,small:true});
  }
  function yGuide(q,p) {
    segment(0,p,q,p,color.guide,1,[4,4]);
    label(String(p),0,p,{dx:-6,align:'right',small:true});
  }
  function axes() {
    for(let n=2;n<=12;n+=2){
      segment(n,0,n,maxP,color.grid,1);
      segment(0,n,maxQ,n,color.grid,1);
    }
    segment(0,0,maxQ,0,color.axis,1.4);
    segment(0,0,0,maxP,color.axis,1.4);
    label('P 价格',0,maxP,{dy:-10,align:'left',small:true});
    label('Q 数量',maxQ,0,{dy:16,align:'right',small:true});
    label('0',0,0,{dx:-7,dy:14,align:'right',small:true});
  }
  function draw() {
    if(step>=2) curve(12,'D');
    if(step>=3) curve(2,'S');
    if(step===2 || step===3){
      const onSupply=step===3;
      for(const p of [4,8]){
        const q=onSupply?p-2:12-p;
        xGuide(q,p);yGuide(q,p);dot(q,p,onSupply?color.s:color.d,3);
      }
    }
    if(step===4){
      xGuide(5,7,'Q* = 5');yGuide(5,7);dot(5,7);
      label('E',5,7,{dx:9,dy:-10,align:'left'});
    }
  }
  function shift() {
    const picked=scenarios[scenarioSelect.value];
    if(picked.curve){
      curve(12,'D');curve(2,'S');
      const nextQ=picked.curve==='D'?3:7;
      const ink=picked.curve==='D'?color.d:color.s;
      for(const [q,p,name] of [[5,7,'A'],[nextQ,9,'B']]){
        xGuide(q,p);yGuide(q,p);dot(q,p,ink);
        label(name,q,p,{dx:8,dy:-10,align:'left'});
      }
      return;
    }
    if(picked.d!==12)curve(12,'D',true);
    if(picked.s!==2)curve(2,'S',true);
    curve(picked.d,'D',false,picked.d===12?'D':'D₁');
    curve(picked.s,'S',false,picked.s===2?'S':'S₁');
    if(compare==='fixed'){
      const buy=picked.d-7, sell=7-picked.s;
      yGuide(Math.max(buy,sell,5),7);
      xGuide(5,7);dot(5,7);
      if(picked.d!==12){xGuide(buy,7);dot(buy,7,color.d);}
      if(picked.s!==2){xGuide(sell,7);dot(sell,7,color.s,picked.d!==12?2.5:4);}
      return;
    }
    const q=(picked.d-picked.s)/2,p=picked.d-q;
    xGuide(5,7);yGuide(5,7);dot(5,7,color.guide,3);
    label('E₀',5,7,{dx:-8,dy:-11,align:'right'});
    xGuide(q,p);yGuide(q,p);dot(q,p);
    label('E₁',q,p,{dx:9,dy:-10,align:'left'});
  }
  function surplus() {
    const selected=policySelect.value;
    const {q,pb,ps}=policies[selected];
    if(area!=='ps')polygon([[0,pb],[0,12],[q,12-q],[q,pb]],color.cs);
    if(area!=='cs')polygon([[0,2],[0,ps],[q,ps],[q,2+q]],color.ps);
    if(area==='all'&&selected==='tax')polygon([[0,ps],[0,pb],[q,pb],[q,ps]],color.tax);
    if(area==='all'&&selected!=='base')polygon([[q,2+q],[q,12-q],[5,7]],color.loss);
    curve(12,'D');curve(2,'S');
    yGuide(q,pb);
    if(pb!==ps)yGuide(q,ps);
    xGuide(q,12-q);
    if(selected!=='base'){xGuide(5,7);dot(5,7,color.guide,3);}
    if(selected==='cap'){
      segment(0,5,7,5,color.policy,1.5,[5,3]);
      xGuide(7,5);dot(7,5,color.d,3.2);
    }
    dot(q,ps,color.s);
    if(pb!==ps)dot(q,pb,color.d);
    if(area!=='ps')label('CS',1.3,selected==='tax'?10.1:8.7);
    if(area!=='cs')label('PS',1.1,selected==='base'?5.5:4.25);
    if(area==='all'&&selected==='tax')label('税收',1.25,7);
    if(area==='all'&&selected!=='base')label('损失',4.25,7,{dx:5,dy:-7,small:true});
  }
  const painters={draw,shift,surplus};
  function paint() {
    const width=canvas.clientWidth;
    if(!ctx || width<80)return;
    const height=Math.max(255,Math.min(370,Math.round(width*.72)));
    const scale=Math.min(window.devicePixelRatio || 1,2);
    canvas.width=Math.round(width*scale);
    canvas.height=Math.round(height*scale);
    canvas.style.height=height+'px';
    ctx.setTransform(scale,0,0,scale,0,0);
    box={left:39,right:width-19,top:27,bottom:height-34};
    axes();
    painters[mode]();
  }
  function present(title,detail,remember,links=[]) {
    const lines=[['h2',title],['p',detail],['p',remember]];
    get('graph-explanation').replaceChildren(...lines.map(([tag,value],i)=>{
      const node=document.createElement(tag);
      node.textContent=value;
      if(i===2)node.className='graph-memory';
      return node;
    }));
    get('graph-exercises').replaceChildren(...links.map(([href,text])=>{
      const a=document.createElement('a');
      a.href=href;a.textContent=text;
      return a;
    }));
    canvas.setAttribute('aria-label',title);
  }
  function legend(items) {
    get('graph-key').replaceChildren(...items.map(([kind,text])=>{
      const span=document.createElement('span');
      span.dataset.kind=kind;span.textContent=text;
      return span;
    }));
  }
  function describeDraw() {
    const [title,detail]=drawText[step-1];
    present(title,detail,step===1?'横轴数量，纵轴价格。':'写坐标时数量在前，价格在后。',step===4?[['#calc-wheat','练小麦均衡与限价']]:[]);
    legend([...(step>=2?[['d','需求 D']]:[]),...(step>=3?[['s','供给 S']]:[])]);
    get('graph-caption').textContent='第 '+step+' 步 / 共 4 步';
  }
  function describeShift() {
    const picked=scenarios[scenarioSelect.value];
    get('graph-compare').hidden=Boolean(picked.curve);
    let title, consequence;
    if(picked.curve){
      title='本品价格变，沿原曲线走';
      consequence='图中的 A 和 B 是同一条曲线上的两个点。';
    } else if(compare==='fixed'){
      title='固定价格，横着读数量';
      consequence='原来 7 元对应 5 杯，现在同价下需求量 '+(picked.d-7)+' 杯、供给量 '+(7-picked.s)+' 杯。相同价格对应的数量变大叫右移，变小叫左移。';
    } else {
      title='移动后，重找交点';
      const q=(picked.d-picked.s)/2,p=picked.d-q;
      consequence='原均衡 E₀ 为 7 元、5 杯。新均衡 E₁ 为 '+p+' 元、'+q+' 杯。';
      if(scenarioSelect.value==='both')consequence+='本例价格不变是两个影响正好抵消，通常价格方向取决于移动幅度。';
    }
    present(title,picked.text+' '+consequence,'先问：题干改的是本品价格，还是收入、偏好、成本等条件？',[['#quiz-t2','练供需移动选择题'],['#calc-ride','看网约车抽成题']]);
    legend([['d','需求 D'],['s','供给 S'],...(!picked.curve?[['old','虚线：原曲线']]:[])]);
    get('graph-caption').textContent=picked.curve?'A、B 是同线上的两个点。':compare==='fixed'?'虚线是旧曲线，实线是现状。水平线用于比较数量。':'E₀ 为原均衡，E₁ 为新均衡。';
  }
  function describeSurplus() {
    const selected=policySelect.value;
    const {q,pb,ps,cs,psValue}=policies[selected];
    const csText=selected==='cap'
      ? '涂需求线下方、实付价上方，到成交量 3 为止。梯形面积＝(7 + 4) × 3 ÷ 2＝16.5 元。'
      : '每杯的消费者剩余是愿付价减实付价。涂需求线下方、实付价上方，到成交量为止。消费者剩余＝½ × '+q+' × (12 − '+pb+')＝'+cs+' 元。';
    const psText='在竞争市场中，每杯的生产者剩余是实收价减边际成本。涂实收价下方、供给线上方，到成交量为止。生产者剩余＝½ × '+q+' × ('+ps+' − 2)＝'+psValue+' 元。';
    const complete={
      base:'均衡价 7 元、成交 5 杯。价格线上方的消费者剩余和下方的生产者剩余各为 12.5 元，合计 25 元。',
      tax:'标出买价 9 元、卖价 5 元，成交 3 杯。消费者和生产者剩余各 4.5 元；紫色税收＝4 × 3＝12 元；粉色损失＝½ × (5 − 3) × 4＝4 元。',
      cap:'限价 5 元时，愿买 7 杯、愿卖 3 杯，成交只有 3，短缺 4。若分给愿付最高的人，CS 为梯形 16.5 元，PS 为 4.5 元，社会损失为 4 元。',
    };
    const titles={cs:'只涂消费者剩余',ps:'只涂生产者剩余',all:'先找成交量，再涂面积'};
    present(titles[area],area==='cs'?csText:area==='ps'?psText:complete[selected],'两种剩余都只涂实际成交范围。买价与卖价之间可能是政府税收，失去的互利交易才是无谓损失。',[['#calc-tax23','练征税前后的剩余'],['#calc-laptop','进阶：关税福利图']]);
    const items=[['d','需求 D'],['s','供给 S']];
    if(area!=='ps')items.push(['cs','消费者剩余']);
    if(area!=='cs')items.push(['ps','生产者剩余']);
    if(area==='all'&&selected==='tax')items.push(['tax','税收']);
    if(area==='all'&&selected!=='base')items.push(['loss','无谓损失']);
    legend(items);
    get('graph-caption').textContent=selected==='cap'?'限价示意按有效配给计算。':'本例采用直线供需，以便计算面积。';
  }
  function update() {
    for(const name of Object.keys(painters))get('graph-'+name+'-controls').hidden=name!==mode;
    for(const [key,current] of [['graph-mode',mode],['draw-step',String(step)],['graph-compare',compare],['graph-area',area]]){
      for(const b of panel.querySelectorAll('[data-'+key+']'))b.setAttribute('aria-pressed',String(b.getAttribute('data-'+key)===current));
    }
    if(mode==='draw')describeDraw();
    else if(mode==='shift')describeShift();
    else describeSurplus();
    paint();
  }
  panel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const data=button.dataset;
    if(data.graphMode)mode=data.graphMode;
    else if(data.drawStep)step=Number(data.drawStep);
    else if(data.graphCompare)compare=data.graphCompare;
    else if(data.graphArea)area=data.graphArea;
    else return;
    update();
  });
  scenarioSelect.addEventListener('change',()=>{compare='fixed';update();});
  policySelect.addEventListener('change',()=>{area='all';update();});
  function fromHash() {
    const match=location.hash.match(/^#graphs-(draw|shift|surplus)$/);
    if(match){mode=match[1];update();}
    else if(location.hash==='#graphs')paint();
  }
  let previousWidth=-1;
  new ResizeObserver(entries=>{
    const width=entries[0].contentRect.width;
    if(width!==previousWidth){previousWidth=width;paint();}
  }).observe(panel.querySelector('.graph-canvas-card'));
  window.addEventListener('hashchange',fromHash);
  update();
  fromHash();
})();
