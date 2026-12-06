const get = id => document.getElementById(id);
const {questions,topics} = JSON.parse(get('bank').textContent);
const panels = [...document.querySelectorAll('main > .panel')];
const year = get('year-filter');
const topic = get('topic-filter');
const wrong = get('wrong');
const letters = 'ABCD';
const progress = window.studyProgress;
let answers = progress.answers();
function restoreScope(){
  const scope = progress.scope();
  if (!scope) return;
  const [savedYear, savedTopic] = scope.split(':');
  year.value = savedYear;
  topic.value = savedTopic;
}
let pool = [];
let index = 0;
let retry;
let reviewing = false;
let redone = {};
const key = () => year.value + ':' + topic.value;
const isWrong = question => Number.isInteger(answers[question.id]) && answers[question.id] !== question.answer;
function filtered(){
  return questions.filter(q => (year.value === 'all' || String(q.year) === year.value) &&
    (topic.value === 'all' || String(q.topic) === topic.value));
}
function resetPool(){
  pool = filtered().filter(q => !reviewing || isWrong(q));
  index = reviewing ? 0 : Math.min(pool.length, Math.max(0, progress.position(key())));
  retry = undefined;
  redone = {};
  render();
}
function setIndex(newIndex){
  index = Math.max(0, Math.min(newIndex, pool.length));
  retry = undefined;
  if (!reviewing) {
    progress.recordPosition(key(), index);
  }
  render();
  get('question').focus();
}
function updateWrong(){
  const count = filtered().filter(isWrong).length;
  wrong.textContent = reviewing ? '回到本组全部题' : '错题重练' + (count ? ' ' + count : '');
  wrong.disabled = !reviewing && !count;
  wrong.setAttribute('aria-pressed',String(reviewing));
}
function picks(){
  return reviewing ? redone : answers;
}
function render(){
  const total = questions.filter(q => Number.isInteger(answers[q.id])).length;
  get('hero-progress-label').textContent = '已答 ' + total + ' / ' + questions.length + ' 题';
  get('hero-progress').value = total;
  const current = pool[index];
  const options = get('options');
  const answered = pool.filter(q => Number.isInteger(picks()[q.id])).length;
  updateWrong();
  get('quiz-status').textContent = '本组已答 ' + answered + ' / ' + pool.length + (reviewing ? ' · 错题重练' : '');
  get('feedback').hidden = true;
  get('done').hidden = Boolean(current);
  options.replaceChildren();
  get('previous').disabled = index <= 0;
  get('next').disabled = !current;
  get('next').textContent = index === pool.length - 1 ? '本组结果' : '下一题';
  get('q-count').textContent = current ? (index+1) + ' / ' + pool.length : '本组结果';
  if (!current){
    const correct = pool.filter(q => picks()[q.id] === q.answer).length;
    get('question').textContent = pool.length ? '本组练习结果' : '这组暂时没有可做的题';
    get('tally').textContent = pool.length ? '已答 ' + answered + ' 题，答对 ' + correct + ' 题。可继续未答题，或重练答错的题。' : '换一个考点或年份看看。';
    get('resume').hidden = answered === pool.length;
    get('start-over').hidden = !pool.length;
    return;
  }
  get('question').textContent = current.stem;
  current.options.forEach((text,i) => {
    const button = document.createElement('button');
    const letter = document.createElement('span');
    letter.className = 'letter';
    letter.textContent = letters[i];
    button.className = 'option';
    button.type = 'button';
    button.dataset.pick = i;
    button.append(letter,document.createTextNode(text));
    options.append(button);
  });
  const selected = picks()[current.id];
  if (retry !== current.id && Number.isInteger(selected)) explain(current,selected);
}
function explain(question, selected){
  get('feedback').hidden = false;
  get('verdict').firstElementChild.textContent = selected === question.answer
    ? '答对了，选 ' + letters[selected]
    : '你选了 ' + letters[selected] + '。正确答案是 ' + letters[question.answer] + '。';
  get('why').textContent = question.explanation;
  const origin = question.year
    ? question.year + (question.year === 2026 ? ' 作业' : ' 期中') + '第 ' + question.n + ' 题' + (question.adapted ? '（按模型条件改写）' : '')
    : '补充变式 · ' + question.origin;
  get('ref').textContent = '考点 ' + topics[question.topic - 1] + ' ｜ ' + origin;
  for (const button of get('options').children){
    const choice = Number(button.dataset.pick);
    button.disabled = true;
    if (choice === question.answer) button.dataset.mark = 'right';
    else if (choice === selected) button.dataset.mark = 'wrong';
  }
}
get('options').addEventListener('click', event => {
  const button = event.target.closest('button.option');
  const q = pool[index];
  if (!button || button.disabled || !q) return;
  const pick = Number(button.dataset.pick);
  progress.recordAnswer(q.id, pick);
  answers = progress.answers();
  if (reviewing) redone[q.id] = pick;
  retry = undefined;
  render();
});
for (const filter of [year,topic]) filter.addEventListener('change',() => {
  reviewing = false;
  resetPool();
  progress.recordPosition(key(), index);
});
wrong.addEventListener('click',() => {reviewing = !reviewing;resetPool();});
get('retry').addEventListener('click',() => {
  retry = pool[index].id;
  render();
  get('options').querySelector('button')?.focus();
});
get('next').addEventListener('click',() => setIndex(index + 1));
get('previous').addEventListener('click',() => setIndex(index - 1));
get('resume').addEventListener('click',() => {
  const first = pool.findIndex(q => !Number.isInteger(picks()[q.id]));
  if (first >= 0) setIndex(first);
});
get('start-over').addEventListener('click',() => setIndex(0));
document.addEventListener('click',event => {
  const button = event.target.closest('button[data-disclosure]');
  if (!button) return;
  for (const detail of button.closest('.panel').querySelectorAll('.list > details')) {
    detail.open = button.dataset.disclosure === 'open';
  }
});
function show(){
  const id = location.hash.slice(1) || 'start';
  const topicRoute = /^quiz-t([1-9]|1[0-2])$/.exec(id);
  const graphRoute = /^graphs-(draw|shift|surplus)$/.test(id);
  const candidate = get(id);
  const panel = candidate?.closest('.panel') || (topicRoute ? get('quiz') : graphRoute ? get('graphs') : get('start'));
  if (topicRoute) {
    year.value = 'all';
    topic.value = topicRoute[1];
    reviewing = false;
    resetPool();
  }
  for (const current of panels) current.hidden = current !== panel;
  for (const anchor of document.querySelectorAll('header nav a')){
    if (anchor.hash.slice(1) === panel.id) anchor.setAttribute('aria-current','page');
    else anchor.removeAttribute('aria-current');
  }
  if (candidate && candidate !== panel) {
    if (candidate.tagName === 'DETAILS') {
      const surrounding = candidate.parentElement.closest('details');
      if (surrounding) surrounding.open = true;
      candidate.open = true;
    }
    requestAnimationFrame(() => candidate.scrollIntoView());
  } else window.scrollTo(0,0);
}
get('topics').addEventListener('click',event=>{
  const choice=event.target.closest('.miniquiz button');
  if(!choice)return;
  const quiz=choice.closest('.miniquiz');
  for(const b of quiz.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===choice));
  quiz.querySelector('.feedback').textContent=choice.dataset.index===quiz.dataset.correct ? quiz.dataset.got : quiz.dataset.miss;
});
window.addEventListener('hashchange',show);
restoreScope();
resetPool();
show();
progress.start(initial => {
  answers = progress.answers();
  if (initial && !reviewing && !location.hash.startsWith('#quiz-t')) {
    restoreScope();
    resetPool();
  } else render();
});
