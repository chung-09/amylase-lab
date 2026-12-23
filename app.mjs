import { calculate, validateTemperature, COLORS, PROTOCOL, THRESHOLDS, TIME_RANGE, MODEL_VERSION, chartX, chartY } from './model.mjs';

const $ = id => document.getElementById(id);
const EXPERIMENT_TEMPS = [8, 35, 58];
const CURVE_COLORS = { 8: '#2854e8', 35: '#a8690b', 58: '#c2402c' };
const state = { temperature: 8, timeMin: PROTOCOL.timeMin, lowTemp: true, measured: { 8: 0, 35: 5, 58: 2 }, records: [], selectedId: null, counter: 0, busy: false, showModel: false };
let toastTimeout;
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function toast(message, error = false) {
  clearTimeout(toastTimeout);
  $('toast-text').textContent = message;
  $('toast').classList.toggle('error', error);
  $('toast').classList.add('visible');
  toastTimeout = setTimeout(() => $('toast').classList.remove('visible'), 3200);
}
function setTemperature(value) {
  validateTemperature(value);
  state.temperature = value;
  $('temperature-input').value = String(value);
  $('temperature-range').value = String(value);
  $('temp-help').textContent = '';
  $('temperature-input').removeAttribute('aria-invalid');
  document.querySelectorAll('[data-temp]').forEach(button => {
    const selected = Number(button.dataset.temp) === value;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  updateDiagnostics();
}
const settings = () => ({ timeMin: state.timeMin, lowTemp: state.lowTemp });
const clock = minutes => `${String(Math.floor(minutes)).padStart(2, '0')}:${String(Math.round(minutes % 1 * 60)).padStart(2, '0')}`;
function applySettings() {
  $('time-value').textContent = String(state.timeMin);
  $('protocol-time').textContent = String(state.timeMin);
  $('time-range').value = String(state.timeMin);
  $('low-temp').checked = state.lowTemp;
  $('playback-note').textContent = `가상 ${state.timeMin}분의 반응을 약 2초로 재생해요.`;
  updateDiagnostics(); renderChart(); renderCompare(); renderTimeChart();
}
function renderCompare() {
  let before = 0, after = 0, entered = 0;
  for (const temperature of EXPERIMENT_TEMPS) {
    const real = state.measured[temperature];
    for (const lowTemp of [false, true]) {
      const { score } = calculate(temperature, { timeMin: state.timeMin, lowTemp });
      const cell = $(`compare-${temperature}-${lowTemp ? 'after' : 'before'}`);
      const gap = real === null ? null : score - real;
      cell.innerHTML = `<b>${score}점</b><small class="${gap === 0 ? 'match' : 'gap'}">${gap === null ? '' : gap === 0 ? '일치' : `${gap > 0 ? '+' : '−'}${Math.abs(gap)}`}</small>`;
      if (gap === 0) lowTemp ? after++ : before++;
    }
    if (real !== null) entered++;
  }
  $('compare-badge').textContent = `반응 ${state.timeMin}분`;
  $('compare-summary').textContent = entered ? `실험과 일치한 온도: 보정 전 ${before}/${entered} → 보정 후 ${after}/${entered}` : '실험 점수를 입력해주세요.';
}
function buildCompare() {
  $('compare-rows').innerHTML = EXPERIMENT_TEMPS.map(t => `<tr><th scope="row">${t}℃</th><td><select id="measured-${t}" data-measured="${t}" aria-label="${t}℃ 실제 실험 점수"><option value="">—</option>${COLORS.map((_, i) => `<option value="${i}"${state.measured[t] === i ? ' selected' : ''}>${i}점</option>`).join('')}</select></td><td id="compare-${t}-before"></td><td id="compare-${t}-after"></td></tr>`).join('');
}
function renderTimeChart() {
  const svg = $('time-chart');
  const width = Math.max(260, Math.round(svg.getBoundingClientRect().width) || 560), height = 280;
  const left = 40, right = width - 58, top = 14, bottom = 236;
  const x = t => left + t / TIME_RANGE.max * (right - left), y = D => bottom - D * (bottom - top);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  let content = `<title>반응 시간과 녹말 분해</title><line x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}" stroke="#cfd7e3"/>`;
  THRESHOLDS.forEach(value => { content += `<line x1="${left}" y1="${y(value)}" x2="${right}" y2="${y(value)}" stroke="#e1e7ef" stroke-dasharray="3 5"/>`; });
  [0, ...THRESHOLDS].forEach((value, score) => { content += `<text x="${left - 8}" y="${(y(value) + y([...THRESHOLDS, 1][score])) / 2 + 4}" text-anchor="end" font-size="12" fill="#5e6c81">${score}점</text>`; });
  for (const t of [0, 2, 4, 6, 8, 10]) content += `<text x="${x(t)}" y="${bottom + 19}" text-anchor="middle" font-size="12" fill="#5e6c81">${t}</text>`;
  content += `<text x="${right}" y="${height - 5}" text-anchor="end" font-size="12" fill="#5e6c81">반응 시간 (분)</text><line x1="${x(state.timeMin)}" y1="${top}" x2="${x(state.timeMin)}" y2="${bottom}" stroke="#17233a" stroke-width="1.5"/>`;
  const curve = (temperature, lowTemp) => Array.from({ length: 101 }, (_, i) => { const t = i / 10; return `${i ? 'L' : 'M'} ${x(t).toFixed(1)} ${y(calculate(temperature, { timeMin: t, lowTemp }).D).toFixed(1)}`; }).join(' ');
  if (state.lowTemp) content += `<path d="${curve(8, false)}" fill="none" stroke="${CURVE_COLORS[8]}" stroke-width="2" stroke-dasharray="3 5" opacity=".65"/>`;
  for (const temperature of EXPERIMENT_TEMPS) {
    const color = CURVE_COLORS[temperature], end = calculate(temperature, { ...settings(), timeMin: TIME_RANGE.max }).D;
    content += `<path d="${curve(temperature, state.lowTemp)}" fill="none" stroke="${color}" stroke-width="2.5"/><circle cx="${x(state.timeMin)}" cy="${y(calculate(temperature, settings()).D)}" r="5" fill="${color}" stroke="white" stroke-width="2"/><text x="${right + 8}" y="${y(end) + 4}" font-size="13" font-weight="600" fill="${color}">${temperature}℃</text>`;
  }
  svg.innerHTML = content;
}
function readTemperatureInput() {
  const raw = $('temperature-input').value.trim();
  try {
    if (raw === '') throw new RangeError('온도를 입력해주세요.');
    const value = validateTemperature(Number(raw));
    setTemperature(value);
    return value;
  } catch (error) {
    $('temp-help').textContent = error.message;
    $('temperature-input').setAttribute('aria-invalid', 'true');
    return null;
  }
}
function setBusy(value) {
  state.busy = value;
  for (const id of ['temperature-input', 'temperature-range', 'decrease-temp', 'increase-temp', 'run-btn', 'batch-btn', 'time-range', 'low-temp']) $(id).disabled = value;
  document.querySelectorAll('[data-temp], .delete-run, .run-select').forEach(button => button.disabled = value);
  $('run-btn').querySelector('span').textContent = value ? '실험 진행 중…' : '실험 실행';
  $('reset-btn').disabled = value || state.records.length === 0;
}
function setStage(stage) {
  document.querySelectorAll('[data-stage]').forEach(item => item.classList.toggle('active', item.dataset.stage === stage));
}
function renderScale(score = null) {
  $('color-scale').innerHTML = COLORS.map((color, index) => `<div class="scale-item${score === index ? ' current' : ''}" title="${index}점 · ${color.name}: ${color.description}"><span class="scale-swatch" style="background:${color.hex}"></span><span>${index}</span></div>`).join('');
}
function showResult(record) {
  state.selectedId = record.id;
  const color = COLORS[record.score];
  $('observation-body').dataset.phase = 'complete';
  $('sample-id').textContent = `SAMPLE ${String(record.id).padStart(3, '0')}`;
  $('sample-temperature').textContent = `반응 ${record.temperature}℃ → 판독 25℃`;
  $('assay-swatch').style.backgroundColor = color.hex;
  $('reading-score').textContent = String(record.score);
  $('reading-color').textContent = color.name;
  $('reading-description').textContent = color.description;
  $('status-text').textContent = '아이오딘 판독 완료';
  $('virtual-time').textContent = clock(record.timeMin);
  setStage('complete');
  renderScale(record.score);
}
function clearObservation() {
  state.selectedId = null;
  $('observation-body').dataset.phase = 'idle';
  $('sample-id').textContent = 'SAMPLE —';
  $('sample-temperature').textContent = '25℃에서 판독';
  $('assay-swatch').style.backgroundColor = '#e7ebf1';
  $('reading-score').textContent = '—';
  $('reading-color').textContent = '관찰 대기';
  $('reading-description').textContent = '새 시료로 실험을 시작하세요.';
  $('status-text').textContent = '반응 준비 완료';
  $('virtual-time').textContent = '00:00';
  setStage(null);
  renderScale();
}
async function runOne(temperature) {
  const run = settings();
  setTemperature(temperature);
  const id = state.counter + 1;
  $('observation-body').dataset.phase = 'reaction';
  $('sample-id').textContent = `SAMPLE ${String(id).padStart(3, '0')}`;
  $('sample-temperature').textContent = `반응 온도 ${temperature}℃`;
  $('assay-swatch').style.backgroundColor = '#e7ebf1';
  $('reading-score').textContent = '—';
  $('reading-color').textContent = '효소 반응 중';
  $('reading-description').textContent = '같은 초기 조건의 새 시료';
  $('status-text').textContent = `가상 ${run.timeMin}분 반응 진행`;
  $('virtual-time').textContent = '00:00';
  renderScale();
  setStage('reaction');
  for (let step = 1; step <= 5; step++) { await pause(220); $('virtual-time').textContent = clock(run.timeMin * step / 5); }
  $('observation-body').dataset.phase = 'iodine';
  $('reading-color').textContent = '아이오딘 첨가';
  $('reading-description').textContent = '반응 종료 상태에서 색 판독';
  $('status-text').textContent = '25℃에서 색 판독 중';
  setStage('iodine');
  await pause(650);
  const result = { id, ...calculate(temperature, run) };
  state.counter = id;
  state.records.push(result);
  showResult(result);
  renderRecords();
  renderChart();
  return { id, temperature, score: result.score, color: COLORS[result.score].name };
}
async function runBatch(temperatures) {
  if (!Array.isArray(temperatures) || temperatures.length < 1 || temperatures.length > 10) throw new RangeError('한 번에 1~10개의 온도를 실행할 수 있습니다.');
  temperatures.forEach(validateTemperature);
  if (state.busy) throw new Error('진행 중인 실험이 끝난 뒤 다시 실행해주세요.');
  setBusy(true);
  const results = [];
  try {
    for (const temperature of temperatures) results.push(await runOne(temperature));
    toast(temperatures.length === 1 ? `${results[0].temperature}℃ · ${results[0].score}점으로 기록했어요.` : `${temperatures.length}개 온도의 비교 실험을 기록했어요.`);
    return results;
  } finally { setBusy(false); }
}
function scoreBars(score) { return `<span class="score-dashes" aria-hidden="true">${[1,2,3,4,5].map(level => `<i class="${level <= score ? 'filled' : ''}"></i>`).join('')}</span><strong>${score}<small> / 5</small></strong>`; }
function renderRecords() {
  $('records-body').innerHTML = state.records.map(record => `<tr class="${record.id === state.selectedId ? 'selected-row' : ''}"><td><button class="run-select" data-select="${record.id}" aria-label="실험 ${record.id}의 관찰 결과 보기" ${state.busy ? 'disabled' : ''}>#${String(record.id).padStart(2,'0')}</button></td><td><span class="table-temp">${record.temperature}<small>℃</small></span></td><td>${record.timeMin}분</td><td>${record.lowTemp ? '켬' : '끔'}</td><td><span class="color-chip"><i style="background:${COLORS[record.score].hex}"></i>${COLORS[record.score].name}</span></td><td><div class="score-cell">${scoreBars(record.score)}</div></td><td><button class="delete-run" data-delete="${record.id}" aria-label="실험 ${record.id} 삭제" ${state.busy ? 'disabled' : ''}>${icon('close')}</button></td></tr>`).join('');
  $('record-count').textContent = String(state.records.length);
  $('records-empty').classList.toggle('hidden', state.records.length > 0);
  $('copy-btn').disabled = state.records.length === 0;
  $('csv-btn').disabled = state.records.length === 0;
  $('reset-btn').disabled = state.busy || state.records.length === 0;
}
function renderChart() {
  const svg = $('result-chart');
  const width = Math.max(280, Math.round(svg.getBoundingClientRect().width) || 640);
  const endX = width - 22;
  const xPosition = temperature => chartX(temperature, width);
  svg.setAttribute('viewBox', `0 0 ${width} 280`);
  let content = '<title>반응 온도와 녹말 분해 점수</title><desc>가로축은 5도부터 80도까지의 수치형 온도 축, 세로축은 0점부터 5점입니다.</desc>';
  for (let score = 0; score <= 5; score++) {
    const y = chartY(score);
    content += `<line x1="48" y1="${y}" x2="${endX}" y2="${y}" stroke="#e7ecf3" stroke-dasharray="${score === 0 ? '0' : '3 5'}"/><text x="28" y="${y+4}" text-anchor="middle" font-size="12" fill="#64748b" font-family="monospace">${score}</text>`;
  }
  for (const temperature of [5,20,40,60,80]) {
    const x = xPosition(temperature);
    content += `<text x="${x}" y="254" text-anchor="middle" font-size="12" fill="#64748b" font-family="monospace">${temperature}</text>`;
  }
  content += `<text x="48" y="16" fill="#64748b" font-size="12">분해 점수</text><text x="${endX}" y="276" text-anchor="end" fill="#64748b" font-size="12">반응 온도 (℃)</text>`;
  if (state.showModel) {
    let path = `M ${xPosition(5)} ${chartY(calculate(5, settings()).score)}`;
    for (let temperature=6; temperature<=80; temperature++) path += ` H ${xPosition(temperature)} V ${chartY(calculate(temperature, settings()).score)}`;
    content += `<path d="${path}" fill="none" stroke="#afbcd4" stroke-width="2" stroke-dasharray="4 5"/><text x="${endX}" y="17" text-anchor="end" font-size="12" fill="#64748b">점선: 모델</text>`;
  }
  const byTemperature = new Map();
  const sameSettings = record => record.timeMin === state.timeMin && record.lowTemp === state.lowTemp;
  const others = new Map(state.records.filter(record => !sameSettings(record)).map(record => [`${record.temperature}/${record.timeMin}/${record.lowTemp}`, record]));
  for (const record of others.values()) content += `<g class="graph-run" data-select="${record.id}" role="button" tabindex="0" aria-label="다른 설정의 기록: ${record.temperature}도 ${record.score}점, ${record.timeMin}분, 저온 보정 ${record.lowTemp ? '켬' : '끔'}"><title>${record.temperature}℃ · ${record.score}점 · ${record.timeMin}분 · 저온 보정 ${record.lowTemp ? '켬' : '끔'}</title><circle cx="${xPosition(record.temperature)}" cy="${chartY(record.score)}" r="5" fill="white" stroke="#8a99b3" stroke-width="2"/></g>`;
  for (const record of state.records.filter(sameSettings)) {
    const group = byTemperature.get(record.temperature) || { record, count:0 };
    group.record = record; group.count++;
    byTemperature.set(record.temperature, group);
  }
  const points = [...byTemperature.values()].sort((a,b) => a.record.temperature-b.record.temperature);
  if (points.length > 1) {
    const path = points.map(({record},i) => `${i ? 'L' : 'M'} ${xPosition(record.temperature)} ${chartY(record.score)}`).join(' ');
    content += `<path d="${path}" fill="none" stroke="#4e72e7" stroke-width="2" stroke-linejoin="round"/>`;
  }
  points.forEach(({record,count}) => {
    const x = xPosition(record.temperature), y = chartY(record.score);
    const selected = record.id === state.selectedId;
    if (selected) content += `<circle cx="${x}" cy="${y}" r="10" fill="#2854e813" stroke="#2854e825"/>`;
    content += `<g class="graph-run" data-select="${record.id}" role="button" tabindex="0" aria-label="${record.temperature}도 ${record.score}점, ${count}회 실행. 관찰 결과 보기"><title>${record.temperature}℃ · ${record.score}점 · ${COLORS[record.score].name}${count>1 ? ` · ${count}회` : ''}</title><circle cx="${x}" cy="${y}" r="5" fill="#2854e8" stroke="white" stroke-width="2"/></g>`;
  });
  svg.innerHTML = content;
  $('chart-empty').classList.toggle('hidden', state.records.length > 0 || state.showModel);
  $('chart-count').textContent = `${state.records.length}회`;
  $('unique-temperatures').textContent = points.length ? `${points.length}개` : '—';
  if (points.length) {
    const best = Math.max(...points.map(({record}) => record.score));
    const temperatures = points.filter(({record}) => record.score === best).map(({record}) => record.temperature);
    $('best-score').textContent = `${best} / 5점`;
    $('best-temperature').textContent = `${temperatures.join(' · ')}℃`;
  } else { $('best-score').textContent='—'; $('best-temperature').textContent='—'; }
}
function updateDiagnostics() {
  const result = calculate(state.temperature, settings());
  const format = n => n < 0.0001 && n > 0 ? n.toExponential(3) : n.toFixed(4);
  $('diagnostic-temperature').textContent = `${state.temperature}℃`;
  $('diagnostics').innerHTML = `<div><span>반응 속도 상수 kᵣ (min⁻¹)</span><strong>${format(result.kr)}</strong></div><div><span>불활성화 상수 k𝒹 (min⁻¹)</span><strong>${format(result.kd)}</strong></div><div><span>저온 보정 계수 f</span><strong>${result.factor.toFixed(4)}</strong></div><div><span>${result.timeMin}분 뒤 활성 효소의 상대량</span><strong>${format(result.remainingActivity)}</strong></div><div><span>모델 내부 지표 D → 점수</span><strong>${result.D.toFixed(4)} → ${result.score}점</strong></div>`;
}
function selectRecord(id) {
  if (state.busy) return;
  const record = state.records.find(item => item.id === id);
  if (!record) return;
  showResult(record); renderRecords(); renderChart();
}
function deleteRecord(id) {
  if (state.busy) return;
  state.records = state.records.filter(record => record.id !== id);
  if (state.selectedId === id) {
    if (state.records.length) showResult(state.records[state.records.length-1]);
    else clearObservation();
  }
  renderRecords(); renderChart(); toast(`실험 #${String(id).padStart(2,'0')} 기록을 삭제했어요.`);
}
function clearRecords() {
  if (state.busy) return;
  state.records=[]; state.counter=0;
  clearObservation(); renderRecords(); renderChart(); toast('실험 기록을 초기화했어요.');
}
async function copyText(text, message) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    $('copy-fallback').value = text;
    $('copy-dialog').showModal();
    $('copy-fallback').focus(); $('copy-fallback').select();
  }
}
function exportText() {
  return '아밀레이스 실험 · 교육용 모델 예측값\n고정 조건: pH 7.0, 효소·녹말 상대농도 각각 1.0, 색 판독 25℃\n\n' + state.records.map((record,i) => `조건 ${i+1}: ${record.temperature}℃, ${record.timeMin}분, 저온 보정 ${record.lowTemp ? '켬' : '끔'} => AI 시뮬레이터 예측값 ${record.score}점 (${COLORS[record.score].name})`).join('\n') + '\n\n모델: '+MODEL_VERSION;
}
function downloadCSV() {
  if (!state.records.length) return;
  const rows = [['실험 번호','반응 온도(℃)','반응 시간(분)','저온 보정','pH','효소 상대농도','녹말 상대농도','판독 온도(℃)','녹말 분해 점수(0~5)','대표 색상','결과 종류','모델'],...state.records.map(record => [record.id,record.temperature,record.timeMin,record.lowTemp?'켬':'끔',PROTOCOL.pH,PROTOCOL.enzyme,PROTOCOL.starch,PROTOCOL.readingTemp,record.score,COLORS[record.score].name,'교육용 모델 예측',MODEL_VERSION])];
  const csv = '\uFEFF' + rows.map(row => row.map(value => '"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
  const a = document.createElement('a'); a.href=url; a.download='amylase-lab-results.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('실험 기록을 CSV로 저장했어요.');
}

$('temperature-range').addEventListener('input',event => { if (!state.busy) setTemperature(Number(event.target.value)); });
$('temperature-input').addEventListener('change',readTemperatureInput);
$('temperature-input').addEventListener('keydown',event => { if(event.key==='Enter' && !state.busy) { const value=readTemperatureInput(); if(value!==null) runBatch([value]).catch(error=>toast(error.message,true)); } });
$('decrease-temp').addEventListener('click',()=>setTemperature(Math.max(5,state.temperature-1)));
$('increase-temp').addEventListener('click',()=>setTemperature(Math.min(80,state.temperature+1)));
document.querySelectorAll('[data-temp]').forEach(button=>button.addEventListener('click',()=>setTemperature(Number(button.dataset.temp))));
$('run-btn').addEventListener('click',()=>{const value=readTemperatureInput();if(value!==null)runBatch([value]).catch(error=>toast(error.message,true));});
$('batch-btn').addEventListener('click',()=>runBatch(EXPERIMENT_TEMPS).catch(error=>toast(error.message,true)));
$('time-range').addEventListener('input',event=>{if(!state.busy){state.timeMin=Number(event.target.value);applySettings();}});
$('low-temp').addEventListener('change',event=>{if(!state.busy){state.lowTemp=event.target.checked;applySettings();}});
$('compare-rows').addEventListener('change',event=>{const key=event.target.dataset.measured;if(key){state.measured[key]=event.target.value===''?null:Number(event.target.value);renderCompare();}});
$('model-curve').addEventListener('change',event=>{state.showModel=event.target.checked;renderChart();});
$('records-body').addEventListener('click',event=>{const deleted=event.target.closest('[data-delete]');if(deleted)deleteRecord(Number(deleted.dataset.delete));const selected=event.target.closest('[data-select]');if(selected)selectRecord(Number(selected.dataset.select));});
$('result-chart').addEventListener('click',event=>{const selected=event.target.closest('[data-select]');if(selected)selectRecord(Number(selected.dataset.select));});
$('result-chart').addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){const selected=event.target.closest('[data-select]');if(selected){event.preventDefault();selectRecord(Number(selected.dataset.select));}}});
$('copy-btn').addEventListener('click',()=>{if(state.records.length)copyText(exportText(),'설문지에 붙여 넣을 결과를 복사했어요.');});
$('csv-btn').addEventListener('click',downloadCSV);
$('share-btn').addEventListener('click',()=>copyText(location.origin+location.pathname,'시뮬레이터 주소를 복사했어요.'));
$('reset-btn').addEventListener('click',()=>{if(!state.busy&&state.records.length){$('reset-dialog').returnValue='cancel';$('reset-dialog').showModal();}});
$('reset-dialog').addEventListener('close',()=>{if($('reset-dialog').returnValue==='confirm')clearRecords();});
$('empty-start').addEventListener('click',()=>{$('control-title').scrollIntoView({behavior:'smooth',block:'center'});$('temperature-input').focus({preventScroll:true});});
for (const id of ['model-link','model-badge']) $(id).addEventListener('click',()=>{$('model-details').open=true;});
for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close('cancel');}});

buildCompare(); renderScale(); renderRecords(); setTemperature(8); applySettings();
let resizeFrame;
window.addEventListener('resize', () => { cancelAnimationFrame(resizeFrame); resizeFrame=requestAnimationFrame(()=>{renderChart();renderTimeChart();}); });

// Optional WebMCP: the same state and actions as the visible experiment controls.
const modelContext = document.modelContext;
if (modelContext?.registerTool) {
  const lifecycle = new AbortController();
  const register = tool => {try {Promise.resolve(modelContext.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});} catch {/* Browser feature unavailable. */}};
  register({name:'read_amylase_experiment',description:'Read the current temperature, fixed protocol, experiment records, and busy state.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute:()=>({temperature:state.temperature,...settings(),busy:state.busy,protocol:PROTOCOL,model:MODEL_VERSION,results:state.records.map(record=>({id:record.id,temperature:record.temperature,timeMin:record.timeMin,lowTemp:record.lowTemp,score:record.score,color:COLORS[record.score].name}))})});
  register({name:'run_amylase_experiments',description:'Run and record independent experiments at 1–10 integer temperatures from 5 to 80 degrees Celsius. Waits for the visible experiments to finish.',inputSchema:{type:'object',properties:{temperatures:{type:'array',items:{type:'integer',minimum:5,maximum:80},minItems:1,maxItems:10}},required:['temperatures'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:async input=>{if(!input||typeof input!=='object'||Object.keys(input).some(key=>key!=='temperatures'))throw new TypeError('temperatures만 입력해주세요.');return {results:await runBatch(input.temperatures),model:MODEL_VERSION};}});
  window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});
}
