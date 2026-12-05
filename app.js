"use strict";

(() => {
  const workspace = document.querySelector("#workspace");
  const work = document.querySelector("#work");
  const sidebar = document.querySelector("#sidebar");
  const status = document.querySelector("#status");
  if (!window.microeconomics) {
    work.innerHTML = '<div class="empty"><h2>题库加载失败</h2><p>请刷新页面后重试。</p></div>';
    return;
  }

  const { topics, questions } = window.microeconomics;
  const byId = new Map(questions.map(question => [question.id, question]));
  const byTopic = new Map(topics.map(topic => [topic.id, topic]));
  const choices = ["A", "B", "C", "D"];
  const storageKey = "microeconomics-practice:v1";
  const backupFormat = "microeconomics-practice/v1";
  const mockMinutes = 20;
  const modes = ["practice", "review", "wrong", "mock", "backup"];
  const typeLabels = { all: "全部题型", single: "单项选择", case: "分析计算" };
  const state = { records: {}, drafts: {}, positions: {}, mock: null };
  const selections = new Map();
  const revealed = new Set();
  let storageError = false;
  let previousMode;
  let wrongQueue = [];
  let questionIndex = 0;
  let mockIndex = 0;
  let gridOpen = false;

  const escape = value => String(value).replace(/[&<>"']/g, character =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]
  );
  const review = window.createMicroeconomicsReview?.(window.microeconomicsReviewTopics || [], {
    escape, practiceLink, diagram,
  });
  const isObject = value => value && typeof value === "object" && !Array.isArray(value);
  const validTime = value => Number.isFinite(value) && value >= 0;
  const validChoice = value => Number.isInteger(value) && value >= 0 && value < choices.length;
  const pad = value => String(value).padStart(2, "0");

  function mergeEntries(data) {
    if (!isObject(data)) return 0;
    let changes = 0;
    for (const [id, entry] of Object.entries(isObject(data.records) ? data.records : {})) {
      const question = byId.get(id);
      if (!question || !isObject(entry) || !validTime(entry.at)) continue;
      const valid = question.type === "single"
        ? (validChoice(entry.choice) || (entry.choice === null && entry.result === "wrong"))
        : (entry.result === "right" || entry.result === "wrong");
      if (!valid || (state.records[id] && state.records[id].at >= entry.at)) continue;
      const result = question.type === "single"
        ? (entry.choice === question.answer ? "right" : "wrong")
        : entry.result;
      state.records[id] = { at: entry.at, result, choice: question.type === "single" ? entry.choice : null };
      changes += 1;
    }
    for (const [id, entry] of Object.entries(isObject(data.drafts) ? data.drafts : {})) {
      if (byId.get(id)?.type !== "case" || !isObject(entry) || !validTime(entry.at) || typeof entry.text !== "string") continue;
      if (!state.drafts[id] || state.drafts[id].at < entry.at) {
        state.drafts[id] = { at: entry.at, text: entry.text.slice(0, 4000) };
        changes += 1;
      }
    }
    return changes;
  }

  function validMock(mock) {
    return isObject(mock) && validTime(mock.started) && validTime(mock.deadline) &&
      mock.deadline - mock.started === mockMinutes * 60_000 && validTime(mock.updated) && Array.isArray(mock.ids) &&
      mock.ids.length === 10 && new Set(mock.ids).size === 10 &&
      mock.ids.every(id => byId.get(id)?.type === "single") && isObject(mock.answers) &&
      Object.entries(mock.answers).every(([id, choice]) => mock.ids.includes(id) && validChoice(choice)) &&
      (mock.finished === null || validTime(mock.finished));
  }

  function mergeMock(incoming) {
    if (!validMock(incoming)) return false;
    const local = state.mock;
    if (local && (local.started > incoming.started ||
      (local.started === incoming.started && local.updated >= incoming.updated))) return false;
    state.mock = incoming;
    mockIndex = !local || incoming.started !== local.started ? 0 : mockIndex;
    return true;
  }

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    mergeEntries(saved);
    if (isObject(saved?.positions)) {
      for (const [key, id] of Object.entries(saved.positions)) {
        if (/^(all|[a-z]+):(all|single|case)$/.test(key) && byId.has(id)) state.positions[key] = id;
      }
    }
    mergeMock(saved?.mock);
  } catch {
    storageError = true;
  }

  function save() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      mergeEntries(saved);
      mergeMock(saved?.mock);
    } catch {
      // The current session can replace an unreadable browser backup.
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      storageError = false;
    } catch {
      storageError = true;
      announce("浏览器无法保存进度。刷新或关闭前，请到「进度与备份」导出。");
    }
  }

  function announce(message) {
    status.textContent = message;
  }

  function readRoute() {
    const [page, query = ""] = location.hash.slice(1).split("?");
    const params = new URLSearchParams(query);
    const mode = modes.includes(page) ? page : "practice";
    if (mode === "review") return { mode, ...review?.parse(params) };
    const topic = params.get("topic");
    const type = params.get("type");
    return {
      mode,
      topic: mode === "practice" && byTopic.has(topic) ? topic : "all",
      type: mode === "practice" && Object.hasOwn(typeLabels, type) ? type : "all",
    };
  }

  function practiceLink(topic, type) {
    const params = new URLSearchParams();
    if (topic !== "all") params.set("topic", topic);
    if (type !== "all") params.set("type", type);
    return "#practice" + (params.size ? "?" + params : "");
  }

  function queue(route) {
    if (route.mode === "wrong") return wrongQueue;
    return questions.filter(question => (route.topic === "all" || question.topic === route.topic) &&
      (route.type === "all" || question.type === route.type)).map(question => question.id);
  }

  function wrongIds() {
    return questions.filter(question => state.records[question.id]?.result === "wrong").map(question => question.id);
  }

  function positionKey(route) {
    return route.topic + ":" + route.type;
  }

  function current() {
    const route = readRoute();
    const ids = queue(route);
    return { route, ids, question: byId.get(ids[questionIndex]) };
  }

  function record(question, result, choice = null, at = Date.now()) {
    state.records[question.id] = { result, choice, at: Math.max(at, (state.records[question.id]?.at || 0) + 1) };
  }

  function questionButton(action, label, className = "button", disabled = false) {
    return `<button type="button" class="${className}" data-action="${action}"${disabled ? " disabled" : ""}>${label}</button>`;
  }

  function progressBadge() {
    const done = Object.keys(state.records).length;
    const wrong = wrongIds().length;
    document.querySelector("#overview").textContent = `已练 ${done} / ${questions.length} 题　｜　待复刷 ${wrong} 题`;
    document.querySelector("#wrong-badge").textContent = wrong || "";
  }

  function answerRows(question, selected, checked) {
    const options = question.options.map((value, index) => {
      const result = checked ? (index === question.answer ? "right" : (index === selected ? "wrong" : "")) : "";
      const note = result === "right" ? "正确答案" : result === "wrong" ? "你的答案" : "";
      return `<label class="option"${result ? ` data-result="${result}"` : ""}>
        <input type="radio" name="choice" value="${index}"${selected === index ? " checked" : ""}${checked ? " disabled" : ""}>
        <span class="option-key" aria-hidden="true">${choices[index]}</span>
        <span>${escape(value)}</span>${note ? `<span class="option-note">${note}</span>` : ""}
      </label>`;
    }).join("");
    return `<fieldset class="options" aria-labelledby="question-title"><legend class="sr-only">选择一个答案</legend>${options}</fieldset>`;
  }

  function grid(ids, index, mock = false) {
    const buttons = ids.map((id, i) => {
      const result = mock ? (validChoice(state.mock.answers[id]) ? "selected" : "") : state.records[id]?.result;
      const label = { right: "已答对", wrong: "待复刷", selected: "已作答" }[result] || "未作答";
      return `<button type="button" data-jump="${i}" data-result="${result || ""}" aria-label="第 ${i + 1} 题，${label}"${i === index ? ' aria-current="true"' : ''}>${i + 1}</button>`;
    }).join("");
    return `<details id="question-grid"${gridOpen ? " open" : ""}><summary>题号导航</summary><div class="number-grid">${buttons}</div></details>`;
  }

  function renderSidebar(route) {
    if (route.mode === "review") {
      sidebar.innerHTML = review?.sidebar(route.topic) || "";
      return;
    }
    const isPractice = route.mode === "practice";
    const all = [{ id: "all", label: "全部专题" }, ...topics];
    sidebar.innerHTML = `<section><h2>专题目录</h2>${all.map(topic => {
      const list = questions.filter(question => topic.id === "all" || question.topic === topic.id);
      const done = list.filter(question => state.records[question.id]).length;
      const active = isPractice && topic.id === route.topic;
      return `<a class="topic" href="${practiceLink(topic.id, route.type)}"${active ? ' aria-current="true"' : ""}><span>${topic.label}</span><span class="figures" aria-label="已练 ${done} 题，共 ${list.length} 题">${pad(done)} / ${pad(list.length)}</span></a>`;
    }).join("")}<p class="sidebar-note">数字表示已练题数与该专题总题数。</p></section>`;
  }

  function renderPractice(route) {
    const { ids, question } = current();
    if (!question) {
      work.innerHTML = `<div class="empty"><h2 class="panel-title">${route.mode === "wrong" ? "没有待复刷的题" : "该筛选下暂无题目"}</h2>
        <p>${route.mode === "wrong" ? "选择题答错或分析题标为「再练一次」后，会自动加入错题本。" : "可以切换题型或返回全部专题。"} </p>
        <a class="button primary" href="#practice">返回章节练习</a></div>`;
      return;
    }

    const topic = byTopic.get(question.topic);
    const prior = state.records[question.id];
    const attempt = selections.get(question.id);
    const checked = question.type === "single" && !attempt && Boolean(prior);
    const selected = attempt ? attempt.choice : prior?.choice;
    const open = revealed.has(question.id);
    const caseType = question.type === "case";
    const filter = route.mode === "practice"
      ? `<label class="filter">题型 <select id="type-filter">${Object.entries(typeLabels).map(([id, label]) =>
        `<option value="${id}"${id === route.type ? " selected" : ""}>${label}</option>`).join("")}</select></label>`
      : `<span class="muted">待复刷 ${wrongIds().length} 题</span>`;
    const topicFilter = route.mode === "practice" ? `<label class="filter mobile-topic">专题 <select id="topic-filter">
      ${[{id: "all", label: "全部专题"}, ...topics].map(item => `<option value="${item.id}"${item.id === route.topic ? " selected" : ""}>${item.label}</option>`).join("")}
    </select></label>` : "";
    const choiceFeedback = checked ? `<div id="feedback" tabindex="-1" class="reveal ${prior.result === "right" ? "good" : "bad"}">
      <h3>${prior.result === "right" ? "回答正确" : (prior.choice === null ? "上次自测未答" : "回答有误")} · ${choices[question.answer]}</h3><p>${escape(question.explanation)}</p>
    </div>` : "";
    const caseFeedback = open ? `<div id="feedback" tabindex="-1" class="reveal"><h3>参考解题步骤</h3>
      ${diagram(question.diagram)}<ol>${question.steps.map(step => `<li>${escape(step)}</li>`).join("")}</ol>
      <div class="assessment-actions">
        ${questionButton("case-wrong", "再练一次", "button", prior?.result === "wrong")}
        ${questionButton("case-right", "标为掌握", "button", prior?.result === "right")}
      </div></div>` : "";
    const nextLabel = questionIndex === ids.length - 1 && route.mode === "wrong" ? "完成这轮" :
      questionIndex === ids.length - 1 ? "回到第一题" : "下一题";
    work.innerHTML = `<div class="toolbar${route.mode === "practice" ? " practice-toolbar" : ""}"><h2>${route.mode === "wrong" ? "错题复刷" : route.topic === "all" ? "全部专题" : byTopic.get(route.topic).label}</h2>${topicFilter}${filter}</div>
      <div class="meta"><span>${topic.label} / ${caseType ? "分析计算" : "单项选择"}</span>
        <span class="meta-count">第 ${pad(questionIndex + 1)} / ${pad(ids.length)} 题</span></div>
      <h2 id="question-title" tabindex="-1" class="question${caseType ? " case-question" : ""}">${escape(caseType ? question.title : question.prompt)}</h2>
      ${caseType ? `<p class="case-prompt">${escape(question.prompt)}</p>
        <label class="draft">草稿（可选）<textarea id="case-draft" maxlength="4000" rows="3" placeholder="写下你的公式和计算步骤">${escape(state.drafts[question.id]?.text || "")}</textarea></label>`
        : answerRows(question, selected, checked)}
      ${caseType ? caseFeedback : choiceFeedback}
      <div class="actions"><div>
        ${questionButton("previous", "上一题", "button quiet", questionIndex === 0)}
        ${checked ? questionButton("retry", "重做本题", "button subtle") : ""}
      </div><div>
        ${caseType && !open ? questionButton("reveal", "查看解题步骤", "button primary") : ""}
        ${!caseType && !checked ? questionButton("submit", "提交答案", "button primary", !validChoice(selected)) : ""}
        ${questionButton("next", nextLabel, checked || open ? "button primary" : "button", ids.length === 1 && route.mode !== "wrong")}
      </div></div>
      <p class="sidebar-note">教材定位：${topic.reading}</p>
      ${grid(ids, questionIndex)}`;
  }

  function shuffled(values) {
    const result = [...values];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  function newMock() {
    const singles = questions.filter(question => question.type === "single");
    const ids = topics.map(topic => shuffled(singles.filter(question => question.topic === topic.id))[0].id);
    const additional = shuffled(singles.filter(question => !ids.includes(question.id))).slice(0, 3).map(question => question.id);
    const started = Date.now();
    state.mock = { started, deadline: started + mockMinutes * 60_000, updated: started, ids: shuffled([...ids, ...additional]), answers: {}, finished: null };
    mockIndex = 0;
    gridOpen = true;
    work.querySelector("#question-grid")?.setAttribute("open", "");
    save();
    render(true);
  }

  function finishMock(timedOut) {
    const mock = state.mock;
    if (!mock || mock.finished !== null) return;
    const blank = mock.ids.length - Object.keys(mock.answers).length;
    if (!timedOut && blank && !confirm(`还有 ${blank} 题未答。现在交卷？`)) return;
    mock.finished = Date.now();
    mock.updated = Math.max(mock.finished, mock.updated + 1);
    for (const id of mock.ids) {
      const question = byId.get(id);
      const selected = mock.answers[id] ?? null;
      record(question, selected === question.answer ? "right" : "wrong", selected, mock.finished);
    }
    save();
    if (readRoute().mode === "mock") render(true);
    else progressBadge();
    announce(timedOut ? "自测时间到，已交卷。" : "已交卷，答错和未答的题已加入错题本。");
  }

  function renderMock() {
    const mock = state.mock;
    if (!mock) {
      work.innerHTML = `<div class="mock-start"><h2 class="panel-title" tabindex="-1">${mockMinutes} 分钟限时自测</h2>
        <p>随机抽取 10 道单选，覆盖全部七个专题。交卷后查看得分和解析。</p>
        <p>计时开始后，刷新页面或切换练习模式都会继续计时。</p>
        ${questionButton("start-mock", "开始自测", "button primary")}</div>`;
      return;
    }
    if (mock.finished !== null) {
      const score = mock.ids.filter(id => mock.answers[id] === byId.get(id).answer).length;
      const results = mock.ids.map((id, i) => {
        const question = byId.get(id);
        const selected = mock.answers[id];
        const result = selected === question.answer ? "答对" : validChoice(selected) ? "答错" : "未答";
        return `<li><details class="report"><summary>第 ${i + 1} 题 / ${result} / ${byTopic.get(question.topic).label}</summary>
          <p>${escape(question.prompt)}</p><p>你的答案：${choices[selected] ?? "未作答"}。正确答案：${choices[question.answer]}。${escape(question.options[question.answer])}</p>
          <p>${escape(question.explanation)}</p></details></li>`;
      }).join("");
      work.innerHTML = `<div><h2 class="panel-title" tabindex="-1">自测结果</h2><div class="mock-score">${score} / ${mock.ids.length}</div>
        <p class="muted">答错和未答的题已纳入做题记录，可进入错题本复刷。</p>
        <div class="assessment-actions"><a class="button primary" href="#wrong">复刷错题</a>
        ${questionButton("start-mock", "再测一组")}</div><ol>${results}</ol></div>`;
      return;
    }

    const question = byId.get(mock.ids[mockIndex]);
    work.innerHTML = `<div class="toolbar"><h2>限时自测</h2><span class="timer" id="timer" aria-label="剩余时间"></span></div>
      <div class="meta"><span>已答 ${Object.keys(mock.answers).length} / ${mock.ids.length} 题</span><span class="meta-count">第 ${pad(mockIndex + 1)} / ${mock.ids.length} 题</span></div>
      <h2 id="question-title" tabindex="-1" class="question">${escape(question.prompt)}</h2>
      ${answerRows(question, mock.answers[question.id], false)}
      <div class="actions"><div>
        ${questionButton("previous", "上一题", "button quiet", mockIndex === 0)}
        ${questionButton("next", "下一题", "button quiet", mockIndex === mock.ids.length - 1)}
      </div>${questionButton("finish-mock", "交卷", "button primary")}</div>
      ${grid(mock.ids, mockIndex, true)}`;
    updateTimer();
  }

  function updateTimer() {
    const mock = state.mock;
    if (!mock || mock.finished !== null) return;
    const left = Math.max(0, Math.ceil((mock.deadline - Date.now()) / 1000));
    if (left === 0) {
      finishMock(true);
      return;
    }
    const timer = document.querySelector("#timer");
    if (timer) {
      const value = pad(Math.floor(left / 60)) + ":" + pad(left % 60);
      if (timer.textContent !== value) timer.textContent = value;
    }
  }

  function renderBackup() {
    work.innerHTML = `<div class="backup"><h2 class="panel-title" tabindex="-1">进度与备份</h2>
      <p>做题记录、错题状态和分析题草稿保存在当前浏览器。换设备时，先下载备份，再在另一台设备的同一页面导入。</p>
      <p>导入会合并已有进度。同一题保留时间较新的记录。进行中的限时自测仅保存在原浏览器。</p>
      <div class="backup-controls">
        ${questionButton("export", "下载进度备份", "button primary")}
        ${questionButton("import", "导入备份")}
        <input id="file-input" type="file" accept=".json,application/json" hidden>
      </div></div>`;
  }

  function download() {
    const payload = { format: backupFormat, records: state.records, drafts: state.drafts };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "微观经济学刷题进度-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce("已生成备份文件。可在另一台设备上导入。");
  }

  async function importBackup(file) {
    try {
      if (file.size > 512_000) throw new Error("large backup");
      const payload = JSON.parse(await file.text());
      if (payload?.format !== backupFormat || !isObject(payload.records) || !isObject(payload.drafts)) throw new Error("invalid format");
      const updated = mergeEntries(payload);
      save();
      render();
      announce(storageError ? "已合并备份，浏览器持久保存失败。关闭页面前请重新导出。"
        : updated ? `导入完成，更新了 ${updated} 条作答或草稿记录。` : "导入完成，当前浏览器已包含这些记录。");
    } catch {
      announce("导入失败。请选择此工具导出的 JSON 进度文件。");
    }
  }

  function diagram(kind) {
    if (!kind) return "";
    const config = {
      ceiling: { q: 205, p: 57, title: "最高限价使实际交易量由供给量决定", caption: "限价 P = 20 时，左点为供给量 90，右点为需求量 160。",
        demand: [[20, 55], [200, 10]], supply: [[30, 0], [195, 55]], guides: [[90, 20], [120, 30], [160, 20]],
        prices: [20, 30], quantities: [90, 120, 160] },
      tariff: { q: 97, p: 55, title: "关税收入矩形和两侧的无谓损失", caption: "绿色矩形表示税收，两侧浅金色三角形表示生产和消费扭曲。",
        demand: [[20, 50], [90, 15]], supply: [[20, 0], [75, 55]], guides: [[40, 20], [45, 25], [70, 25], [80, 20]],
        prices: [20, 25], quantities: [40, 45, 70, 80], quantityOffsets: { 40: -4, 45: 4 },
        regions: [["tax", [[45, 20], [45, 25], [70, 25], [70, 20]]], ["loss", [[40, 20], [45, 20], [45, 25]]], ["loss", [[70, 20], [70, 25], [80, 20]]]] },
      monopoly: { q: 55, p: 57, title: "统一定价垄断与竞争产量", caption: "MR 与 MC 相交得到垄断产量 18，取需求线上的价格 32。金色为无谓损失。",
        demand: [[0, 50], [50, 0]], supply: [[0, 14], [51, 14]], mr: [[0, 50], [25, 0]],
        guides: [[18, 32], [36, 14]], prices: [14, 32], quantities: [18, 36],
        regions: [["loss", [[18, 32], [18, 14], [36, 14]]]] },
    }[kind];
    const x = q => 44 + 327 * q / config.q;
    const y = p => 188 - 166 * p / config.p;
    const line = (a, b, cls) => `<line class="${cls}" x1="${x(a[0])}" y1="${y(a[1])}" x2="${x(b[0])}" y2="${y(b[1])}"/>`;
    const label = (px, py, value, anchor = "start") => `<text x="${px}" y="${py}" text-anchor="${anchor}">${value}</text>`;
    const showLine = (points, cls, name) => {
      const endpoint = points[1];
      const [q, p] = endpoint;
      return line(points[0], endpoint, cls) + label(x(q) + 5, y(p) - 4, name);
    };
    const regions = (config.regions || []).map(([cls, points]) =>
      `<polygon class="${cls}" points="${points.map(([q, p]) => x(q) + "," + y(p)).join(" ")}"/>`
    ).join("");
    return `<figure class="chart"><svg viewBox="0 0 405 216" role="img" aria-label="${config.title}">
      ${regions}${line([0, 0], [config.q, 0], "axis")}${line([0, 0], [0, config.p], "axis")}
      ${label(382, 193, "Q")}${label(34, 22, "P", "end")}
      ${config.guides.map(([q, p]) => line([q, p], [q, 0], "guide") + line([q, p], [0, p], "guide")).join("")}
      ${showLine(config.demand, "demand", "D")}${showLine(config.supply, "supply", kind === "monopoly" ? "MC" : "S")}
      ${config.mr ? showLine(config.mr, "marginal", "MR") : ""}
      ${config.prices.map(p => label(36, y(p) + 4, p, "end")).join("")}
      ${config.quantities.map(q => label(x(q) + (config.quantityOffsets?.[q] ?? 0), 206, q, "middle")).join("")}
    </svg><figcaption>${config.caption}</figcaption></figure>`;
  }

  function render(focus = false) {
    const route = readRoute();
    workspace.dataset.mode = route.mode;
    work.setAttribute("aria-label", route.mode === "review" ? "复习资料" : "刷题区");
    sidebar.setAttribute("aria-label", route.mode === "review" ? "复习专题目录" : "专题与练习进度");
    const gridElement = document.querySelector("#question-grid");
    if (gridElement) gridOpen = gridElement.open;
    for (const link of document.querySelectorAll("[data-mode]")) {
      if (link.dataset.mode === route.mode) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const backupLink = document.querySelector("#backup-link");
    if (route.mode === "backup") backupLink.setAttribute("aria-current", "page");
    else backupLink.removeAttribute("aria-current");
    progressBadge();
    renderSidebar(route);
    if (route.mode === "mock") renderMock();
    else if (route.mode === "backup") renderBackup();
    else if (route.mode === "review") {
      work.innerHTML = review?.render(route) || '<div class="empty"><h2>复习资料加载失败</h2><p>请刷新页面后重试。</p></div>';
    } else renderPractice(route);
    if (focus) {
      const target = route.mode === "review" && route.point
        ? work.querySelector(".review-point[open] > summary") : null;
      (target || work.querySelector("#review-title, #question-title, .panel-title[tabindex]") || workspace).focus();
    }
  }

  function routeChanged(focus = false) {
    const route = readRoute();
    if (route.mode === "wrong" && previousMode !== "wrong") {
      wrongQueue = wrongIds();
      for (const id of wrongQueue) {
        revealed.delete(id);
        if (byId.get(id).type === "single") selections.set(id, { choice: null });
      }
      questionIndex = 0;
    } else if (route.mode === "practice") {
      questionIndex = Math.max(0, queue(route).indexOf(state.positions[positionKey(route)]));
    }
    previousMode = route.mode;
    render(focus);
  }

  function jump(index) {
    const route = readRoute();
    if (route.mode === "mock") {
      mockIndex = Math.max(0, Math.min(index, state.mock.ids.length - 1));
    } else {
      const ids = queue(route);
      if (route.mode === "wrong" && index >= ids.length) {
        wrongQueue = wrongIds();
        for (const id of wrongQueue) {
          revealed.delete(id);
          if (byId.get(id).type === "single") selections.set(id, { choice: null });
        }
        questionIndex = 0;
      } else {
        questionIndex = (index + ids.length) % ids.length;
      }
      if (route.mode === "practice") {
        state.positions[positionKey(route)] = ids[questionIndex];
        save();
      }
    }
    render(true);
  }

  work.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const route = readRoute();
    const index = route.mode === "mock" ? mockIndex : questionIndex;
    const action = button.dataset.action;
    if (button.dataset.jump !== undefined) {
      jump(Number(button.dataset.jump));
      return;
    }
    if (action === "next" || action === "previous") {
      jump(index + (action === "next" ? 1 : -1));
      return;
    }
    if (action === "start-mock") return newMock();
    if (action === "finish-mock") return finishMock(false);
    if (action === "export") return download();
    if (action === "import") return document.querySelector("#file-input").click();

    const { question } = current();
    if (!question) return;
    if (action === "retry") {
      selections.set(question.id, { choice: null });
      render(true);
    } else if (action === "submit") {
      const selection = selections.get(question.id);
      if (!selection || !validChoice(selection.choice)) return;
      const result = selection.choice === question.answer ? "right" : "wrong";
      record(question, result, selection.choice);
      selections.delete(question.id);
      save();
      render();
      document.querySelector("#feedback")?.focus();
    } else if (action === "reveal") {
      revealed.add(question.id);
      render();
      document.querySelector("#feedback")?.focus();
    } else if (action === "case-right" || action === "case-wrong") {
      record(question, action === "case-right" ? "right" : "wrong");
      save();
      render();
      announce(action === "case-right" ? "已标为掌握。" : "已加入错题本。");
      work.querySelector('[data-action="next"]:not(:disabled)')?.focus();
    }
  });

  work.addEventListener("change", event => {
    const target = event.target;
    const route = readRoute();
    if (target.id === "type-filter") {
      location.hash = practiceLink(route.topic, target.value);
    } else if (target.id === "topic-filter") {
      location.hash = practiceLink(target.value, route.type);
    } else if (target.id === "file-input" && target.files.length) {
      const file = target.files[0];
      target.value = "";
      importBackup(file);
    } else if (target.name === "choice") {
      const choice = Number(target.value);
      if (route.mode === "mock") {
        const mock = state.mock;
        if (Date.now() >= mock.deadline) return finishMock(true);
        mock.answers[mock.ids[mockIndex]] = choice;
        mock.updated = Math.max(Date.now(), mock.updated + 1);
        save();
        render();
        work.querySelector('input[name="choice"]:checked')?.focus({ preventScroll: true });
      } else {
        const { question } = current();
        selections.set(question.id, { choice });
        work.querySelector('[data-action="submit"]').disabled = false;
      }
    }
  });

  work.addEventListener("input", event => {
    if (event.target.id !== "case-draft") return;
    const { question } = current();
    state.drafts[question.id] = { at: Date.now(), text: event.target.value };
    save();
  });

  document.querySelector(".skip").addEventListener("click", event => {
    event.preventDefault();
    workspace.focus();
  });
  if (review) work.addEventListener("toggle", review.rememberPoint, true);
  window.addEventListener("hashchange", () => routeChanged(true));
  window.addEventListener("storage", event => {
    if (event.key !== storageKey || !event.newValue) return;
    try {
      const external = JSON.parse(event.newValue);
      mergeEntries(external);
      const mockChanged = mergeMock(external?.mock);
      if (mockChanged && readRoute().mode === "mock") render();
      else {
        progressBadge();
        renderSidebar(readRoute());
      }
    } catch {
      // Ignore malformed data received from another tab.
    }
  });
  window.addEventListener("pageshow", updateTimer);
  document.addEventListener("visibilitychange", updateTimer);
  routeChanged(Boolean(readRoute().point));
  window.setInterval(updateTimer, 500);
  if (storageError) announce("当前浏览器无法读取进度。可继续刷题，并从「进度与备份」导出。");
})();
