"use strict";

window.createMicroeconomicsReview = (topics, { escape, practiceLink, diagram }) => {
  const byTopic = new Map(topics.map(topic => [topic.id, topic]));
  const priorities = [
    ["basics", "ceiling", "最高限价"],
    ["policy", "tax", "从量税"],
    ["policy", "tariff", "进口关税"],
    ["cost", "cost-table", "企业成本表"],
    ["structure", "monopoly", "垄断价量与福利"],
  ];

  function link(topic, point) {
    const params = new URLSearchParams();
    if (topic) params.set("topic", topic);
    if (point) params.set("point", point);
    return params.size ? "#review?" + params : "#review";
  }

  function parse(params) {
    const topic = byTopic.get(params.get("topic"));
    const point = topic?.points.find(entry => entry.id === params.get("point"));
    return { topic: topic?.id ?? null, point: point?.id ?? null };
  }

  function renderOverview() {
    return `<div class="review-intro">
      <h2 id="review-title" tabindex="-1">分层复习</h2>
      <p>先浏览全科要点，再进入专题。需要推导时，打开具体考点。</p>
      <div class="review-priorities"><h3>优先练计算和作图</h3>
        <ul>${priorities.map(([topic, point, label]) =>
          `<li><a href="${link(topic, point)}">${label}</a></li>`).join("")}</ul>
      </div>
    </div>
    <section class="review-overview" aria-labelledby="map-title">
      <h3 id="map-title">全科地图</h3>
      <ul class="review-map">${topics.map(topic => `<li><a href="${link(topic.id)}">
        <strong>${escape(topic.title)}</strong>
        <span>${escape(topic.overview)}</span>
      </a></li>`).join("")}</ul>
    </section>`;
  }

  function renderPoint(point, selected) {
    return `<details class="review-point" data-point="${point.id}"${selected ? " open" : ""}>
      <summary>${escape(point.title)}</summary>
      <div class="review-note">
        <dl>
          <div><dt>原理与公式</dt><dd>${escape(point.rule)}</dd></div>
          <div><dt>解题步骤</dt><dd>${escape(point.method)}</dd></div>
          <div><dt>易错点</dt><dd>${escape(point.trap)}</dd></div>
        </dl>
        <div class="review-check"><h4>随手自测</h4>
          <p>${escape(point.check)}</p>
          <details class="review-answer">
            <summary>查看参考解答</summary>
            <div><p>${escape(point.answer)}</p>${diagram(point.diagram)}</div>
          </details>
        </div>
      </div>
    </details>`;
  }

  function render(route) {
    if (!topics.length) return '<div class="empty"><h2>复习资料加载失败</h2><p>请刷新页面后重试。</p></div>';
    const topic = byTopic.get(route.topic);
    if (!topic) return renderOverview();
    return `<article class="review-topic">
      <a class="review-back" href="#review">返回全科地图</a>
      <div class="review-topic-heading">
        <div><h2 id="review-title" tabindex="-1">${escape(topic.title)}</h2>
          <p class="muted">${escape(topic.homework)} ｜ ${escape(topic.reading)}</p></div>
        ${topic.id === "reform" ? "" : `<a class="button quiet" href="${practiceLink(topic.id, "all")}">刷本专题</a>`}
      </div>
      <div class="review-takeaways"><h3>先记这三条</h3>
        <ul>${topic.takeaways.map(item => `<li>${escape(item)}</li>`).join("")}</ul>
      </div>
      <section aria-labelledby="points-title">
        <h3 id="points-title" class="review-points-title">考点明细</h3>
        ${topic.points.map(point => renderPoint(point, route.point === point.id)).join("")}
      </section>
    </article>`;
  }

  function sidebar(active) {
    return `<section><h2>复习目录</h2>
      <a class="topic" href="#review"${active ? "" : ' aria-current="true"'}>全科地图</a>
      ${topics.map(topic => `<a class="topic" href="${link(topic.id)}"${active === topic.id ? ' aria-current="true"' : ""}>${escape(topic.title)}</a>`).join("")}</section>`;
  }

  function rememberPoint(event) {
    const detail = event.target;
    if (!detail.matches(".review-point") || !detail.isConnected) return;
    const [mode, query] = location.hash.slice(1).split("?");
    if (mode !== "review") return;
    const route = parse(new URLSearchParams(query));
    if (!route.topic || (!detail.open && route.point !== detail.dataset.point)) return;
    const lastOpen = detail.closest(".review-topic")?.querySelectorAll(".review-point[open]");
    const point = detail.open ? detail.dataset.point : lastOpen?.[lastOpen.length - 1]?.dataset.point;
    history.replaceState(history.state, "", link(route.topic, point));
  }

  return { parse, render, sidebar, rememberPoint };
};
