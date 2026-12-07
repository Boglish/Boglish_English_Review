'use strict';
const panel=document.querySelector('#panel'),nav=document.querySelector('nav');
const tabs=['안내','Listening','Reading','Writing','Speaking','결과·저장'];
const answers={Listening:{},Reading:{}},writing=['',''],clips=[null,null,null];
const played=new Set(),parts={Listening:0,Reading:0},deadlines={},speakingPrompts=[
 ['Part 1 · Interview','What do you study or do for work?','Which part of your day requires the most concentration? Why?','Where do you usually go when you need a quiet place?','Has that place changed since you first started going there?','Do you prefer to plan journeys or decide as you go? Why?','Tell me about a journey that did not go as planned.'],
 ['Part 2 · Long turn','Describe a practical skill you learned from another person. Say who taught you, what you found difficult, how you practised, and explain how you use the skill now.','After speaking: Would you like to teach someone this skill?'],
 ['Part 3 · Discussion','Why are some practical skills difficult to teach through a book?','How does learning from a friend differ from learning in a class?','Should schools spend more time on practical subjects if this reduces time for academic ones?','Which skills might communities lose when people move away?','Can online teaching help preserve such skills? What might it leave out?']
];
const assignments=[
 'The table shows the percentage of journeys to a university campus made by four means of transport in 2005, 2015 and 2025. Summarise the main features and make comparisons where relevant. Write at least 150 words.',
 'Some people believe that public libraries should spend most of their budget on books. Others think libraries should give equal priority to activities and spaces where people can learn together. Discuss both views and give your own opinion. Support your answer with reasons and examples. Write at least 250 words.'
];
const figures=[['Mode','2005','2015','2025'],['Car','51%','42%','28%'],['Bus','24%','28%','31%'],['Bicycle','9%','13%','22%'],['Walking','16%','17%','19%']];
let activeTab=0,player=null,recorder=null,requestingMic=false,captureStart=0;
function el(tag,text,cls){const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(cls)element.className=cls;return element}
function btn(text,action){const b=el('button',text);b.onclick=action;return b}
function message(text){document.querySelector('#message').textContent=text}
function norm(text){return String(text??'').trim().toLowerCase().replace(/\s+/g,' ')}
function switchTab(n){
 if(requestingMic||recorder||player){message('현재 녹음이나 재생을 마친 뒤 이동하세요.');return}
 activeTab=n;message('');panel.querySelectorAll('[data-clip-url]').forEach(a=>URL.revokeObjectURL(a.dataset.clipUrl));panel.replaceChildren();nav.replaceChildren();
 tabs.forEach((name,i)=>{const b=btn(name,()=>switchTab(i));b.setAttribute('aria-current',String(n===i));nav.append(b)});
 if(n===0){panel.append(el('p','듣기는 각 음원을 한 번 들으며 답하세요. 읽기·쓰기 권장 시간은 각각 60분입니다. 말하기는 파트별 녹음 또는 PC 녹음 파일 첨부로 진행하세요.','tip'),el('p','읽기·듣기를 마치면 원점수와 참고 Band 구간이 표시됩니다. 쓰기·말하기는 평가자가 글과 실제 녹음을 검토한 뒤 종합 구간을 계산합니다. 자체 제작 연습 문제이며 난도와 실제 IELTS 성적의 관계는 검증 전입니다.'),btn('듣기부터 시작',()=>switchTab(1)));return}
 if(n===1||n===2){objective(tabs[n]);return}
 if(n===3){showWriting();return}if(n===4){showSpeaking();return}results();
}
function clock(name,minutes){
 const box=el('div',undefined,'actions'),label=el('span','','clock');
 const update=()=>{const target=deadlines[name];if(!target){label.textContent='권장 '+minutes+'분';return}const sec=Math.ceil((target-Date.now())/1000);label.textContent=sec<=0?'권장 시간 종료':Math.floor(sec/60)+'분 '+(sec%60)+'초 남음'};
 label.dataset.clock=name;box.append(label);if(!deadlines[name])box.append(btn('시간 측정 시작',e=>{deadlines[name]=Date.now()+minutes*60000;e.currentTarget.remove();update()}));label.update=update;update();panel.append(box);
}
setInterval(()=>document.querySelectorAll('[data-clock]').forEach(e=>e.update()),500);
function objective(name){
 const bank=name==='Reading'?reading:listening,idx=parts[name],part=bank[idx];
 panel.append(el('h2',name));if(name==='Reading')clock(name,60);
 const menu=el('div',undefined,'parts');
 bank.forEach((_,i)=>{const b=btn((name==='Reading'?'Passage ':'Part ')+(i+1),()=>{if(player){message('재생이 끝나면 이동할 수 있습니다.');return}parts[name]=i;switchTab(activeTab)});b.disabled=i===idx;menu.append(b)});panel.append(menu,el('h3',part.title));
 const columns=el('div',undefined,name==='Reading'?'split':''),qs=el('div');
 if(name==='Reading'){const text=el('article',undefined,'passage');text.tabIndex=0;part.text.split('\n\n').forEach(p=>text.append(el('p',p)));columns.append(text)}
 else{const play=btn(played.has(idx)?'재생 완료':'음원 1회 재생',async()=>{
 if(player||played.has(idx))return;const audio=new Audio('part'+(idx+1)+'.wav');player=audio;play.disabled=true;
 audio.onended=()=>{played.add(idx);player=null;play.textContent='재생 완료';message('답안을 입력하고 다음 파트로 이동하세요.')};
 const fail=()=>{player=null;play.disabled=false;play.textContent='재생 다시 시도';message('음원 파일과 스피커 연결을 확인하세요.')};audio.onerror=fail;
 try{await audio.play();play.textContent='재생 중…'}catch{fail()} });play.disabled=played.has(idx);panel.append(play)}
 let number=bank.slice(0,idx).reduce((sum,p)=>sum+p.groups.reduce((s,g)=>s+g[2].length,0),0);
 for(const [instructions,choices,items] of part.groups){
 const field=el('fieldset');field.append(el('legend',instructions));
 for(const [prompt] of items){
 const id=++number,mc=prompt.includes(' | A '),options=choices||(mc?['A','B','C']:null);
 const label=el('label',id+'. '+prompt.split(' | ')[0]);
 if(mc)prompt.split(' | ').slice(1).forEach(o=>label.append(el('small',o)));
 const input=el(options?'select':'input');if(options){input.add(new Option('Choose…',''));options.forEach(o=>input.add(new Option(o,o)))}
 input.value=answers[name][id]||'';input.oninput=()=>{answers[name][id]=input.value};input.autocomplete='off';label.append(input);field.append(label)}
 qs.append(field)}
 columns.append(qs);panel.append(columns,btn(idx+1<bank.length?'다음 파트':'다음 영역',()=>{if(player){message('음원 재생 후 이동하세요.');return}if(idx+1<bank.length){parts[name]++;switchTab(activeTab)}else switchTab(activeTab+1);window.scrollTo(0,0)}));
}
function showWriting(){panel.append(el('h2','Academic Writing'));clock('Writing',60);assignments.forEach((prompt,i)=>{
 const card=el('article');card.append(el('h3','Task '+(i+1)+' · '+(i?'40':'20')+' minutes'),el('p',prompt));
 if(!i){const table=el('table');figures.forEach((row,n)=>{const tr=el('tr');row.forEach(c=>tr.append(el(n?'td':'th',c)));table.append(tr)});card.append(table)}
 const input=el('textarea'),count=el('small');input.setAttribute('aria-label','Task '+(i+1)+' answer');input.spellcheck=false;input.value=writing[i];
 input.oninput=()=>{writing[i]=input.value;count.textContent=(input.value.trim().match(/\S+/g)||[]).length+' words'};input.oninput();card.append(input,count);panel.append(card)})}
function showSpeaking(){panel.append(el('h2','Speaking'),el('p','질문을 한 번씩 읽고 영어로 답하세요. 가능하면 진행자가 질문을 차례로 읽어 주세요. Part 1은 4–5분, Part 2는 준비 1분 후 발화 1–2분, Part 3는 4–5분입니다.','tip'));
 speakingPrompts.forEach(([title,...prompts],i)=>{const card=el('article');card.append(el('h3',title));prompts.forEach(p=>card.append(el('p',p)));
 const start=btn('이 파트 녹음',async()=>{
 if(recorder||requestingMic)return;requestingMic=true;start.disabled=true;let stream;
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true});const rec=new MediaRecorder(stream);const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(chunks.length)clips[i]=new Blob(chunks,{type:rec.mimeType});recorder=null;switchTab(4)};
 rec.start(1000);recorder=rec;captureStart=Date.now();stop.disabled=false;message('녹음 중입니다. 답변을 마치면 녹음 완료를 누르세요.')}
 catch{stream?.getTracks().forEach(t=>t.stop());start.disabled=false;message('마이크를 열 수 없습니다. PC 녹음기로 녹음한 뒤 아래에서 파일을 선택해 주세요.')}finally{requestingMic=false}
 });const stop=btn('녹음 완료',()=>{if(recorder?.state==='recording'){recorder.stop();stop.disabled=true}});stop.disabled=true;
 const file=el('input');file.type='file';file.accept='audio/*,.webm,.m4a,.wav,.mp3,.ogg';const label=el('label','이 파트의 녹음 파일 선택');label.append(file);
 file.onchange=()=>{if(file.files[0]){if(recorder||requestingMic){message('녹음을 먼저 마쳐 주세요.');return}clips[i]=file.files[0];switchTab(4)}};
 card.append(start,stop,label);if(clips[i]){const audio=el('audio');audio.controls=true;audio.src=URL.createObjectURL(clips[i]);audio.dataset.clipUrl=audio.src;card.append(audio)}panel.append(card)})}
function skillResult(name){
 const bank=name==='Reading'?reading:listening,items=bank.flatMap(p=>p.groups.flatMap(g=>g[2]));
 const marked=items.map(([prompt,key],i)=>({number:i+1,prompt,answer:answers[name][i+1]||'',key,correct:key.split('|').map(norm).includes(norm(answers[name][i+1]))}));
 const count=marked.filter(x=>x.answer.trim()).length,raw=marked.filter(x=>x.correct).length,finished=count===40&&(name==='Reading'||played.size===4);
 const anchors=name==='Reading'?[[0,0],[15,5],[23,6],[30,7],[35,8],[40,9]]:[[0,0],[16,5],[23,6],[30,7],[35,8],[40,9]];
 const low=anchors.filter(([x])=>x<=raw).at(-1)[1],high=anchors.find(([x])=>x>=raw)[1];
 return {count,raw,range:finished?[low,high]:null,marked};
}
function results(){panel.append(el('h2','응시 결과'),el('p','40문항 전체를 응답하고 듣기는 네 음원을 모두 들으면 공식 평균 원점수 예시와 비교한 참고 구간을 표시합니다. 구간은 실제 성적의 오차 범위가 아닙니다. 0과 9는 척도 양끝입니다.','tip'));
 for(const name of ['Listening','Reading']){const r=skillResult(name);panel.append(el('p',name+' · '+r.count+'/40 응답 · '+r.raw+'개 정답 · '+(r.range?'참고 Band '+r.range.join('–'):'Band 산출 대기')))}
 panel.append(el('p','Writing '+writing.filter(v=>v.trim()).length+'/2과제 작성 · Speaking '+clips.filter(Boolean).length+'/3파트 녹음. 저장한 ZIP을 평가자에게 전달하세요. 평가자는 압축을 풀고 평가표.html을 열어 결과를 작성할 수 있습니다.'),btn('답안·녹음·평가표 저장 (ZIP)',save));
 const a=el('a','IELTS 공식 원점수 및 평가 기준');a.href='https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail';a.target='_blank';const source=el('p');source.append(a);panel.append(source);
}
function escapeHTML(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function save(){const pack=new JSZip(),data={exam:'Academic 01',date:new Date().toISOString(),Listening:skillResult('Listening'),Reading:skillResult('Reading'),writing,assignments,figures,speakingPrompts,recordings:[]};
 try{for(const [i,blob] of clips.entries()){if(!blob){data.recordings.push(null);continue}const ext=blob.name?.match(/\.(wav|mp3|ogg|m4a|mp4|webm|aac|flac)$/i)?.[1]||({ 'audio/mp4':'m4a','audio/wav':'wav','audio/ogg':'ogg'}[blob.type.split(';')[0]]||'webm');const path='part-'+(i+1)+'.'+ext;data.recordings.push(path);pack.file(path,blob)}
 pack.file('answers.json',JSON.stringify(data,null,2));pack.file('평가표.html',makeReport(data));
 const url=URL.createObjectURL(await pack.generateAsync({type:'blob'})),a=el('a');a.href=url;a.download='Boglish-Academic-01.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);message('ZIP 파일을 다운로드 폴더에서 확인하세요.')}
 catch(e){message('저장 실패. 이 창을 유지하고 다시 시도해 주세요. '+e.message)}}
function makeReport(d){
 const W=['과제 수행과 응답','내용 조직과 연결','어휘 범위와 정확성','문법 범위와 정확성'],S=['유창성과 내용 연결','어휘 범위와 정확성','문법 범위와 정확성','발음 명료도'];
 const fields=(criteria,id,available)=>criteria.map((c,i)=>'<label>'+c+' <input type="number" min="0" max="9" step="0.5" data-part="'+id+'" aria-label="'+c+'" '+(available?'':'disabled')+'></label>').join('');
 const objective=['Listening','Reading'].map(k=>'<h2>'+k+' · '+d[k].raw+'/40 · '+(d[k].range?'참고 Band '+d[k].range.join('–'):'부분 응시')+'</h2><details><summary>응답·정답 대조</summary>'+d[k].marked.map(q=>'<p>'+q.number+'. '+escapeHTML(q.prompt)+'<br>응답 '+escapeHTML(q.answer||'—')+' / 정답 '+escapeHTML(q.key)+'</p>').join('')+'</details>').join('');
 return '<!doctype html><html lang="ko"><meta charset="utf-8"><title>Academic 01 평가표</title><style>body{max-width:850px;margin:auto;padding:24px;font:17px/1.7 system-ui}label{display:block}input{width:4em}pre{white-space:pre-wrap}textarea{width:100%;height:6em}audio{display:block}output{font-weight:bold}</style><h1>Academic 01 평가표</h1>'+objective+
 '<p><a href="https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail">IELTS 공식 평가 기준</a>을 열어 각 항목에 0–9점을 입력하세요. 평가 근거가 부족하면 비워 두세요.</p>'+
 d.writing.map((v,i)=>'<h2>Writing Task '+(i+1)+'</h2><p>'+escapeHTML(assignments[i])+'</p>'+(!i?'<pre>'+figures.map(row=>row.join('   ')).join('\n')+'</pre>':'')+'<pre>'+escapeHTML(v)+'</pre>'+fields(W,'w'+i,!!v.trim())).join('')+
 '<h2>Speaking</h2>'+d.recordings.map((f,i)=>'<h3>Part '+(i+1)+'</h3><p>'+speakingPrompts[i].slice(1).map(escapeHTML).join('<br>')+'</p>'+(f?'<audio controls src="'+f+'"></audio>':'녹음 없음')).join('')+'<p>세 녹음을 직접 듣고, 이해 가능한 발음과 발화 흐름을 포함해 전체 수행을 평가하세요.</p>'+fields(S,'s',d.recordings.every(Boolean))+
 '<p><label>근거와 다음 연습 <textarea></textarea></label></p><p><output id="bands"></output></p><button onclick="window.print()">평가 결과 인쇄 / PDF 저장</button><p>원점수 기준은 회차에 따라 달라집니다. 이 구간은 학습 참고용이며 실제 시험 예측 오차는 검증되지 않았습니다.</p><script>const ranges='+JSON.stringify([d.Listening.range,d.Reading.range])+';'+reviewLogic.toString()+';document.oninput=reviewLogic;reviewLogic();</'+'script></html>';
}
function reviewLogic(){
 function avg(id){const a=[...document.querySelectorAll('[data-part="'+id+'"]')];return a.some(e=>e.disabled||e.value===''||!e.validity.valid)?null:a.reduce((s,e)=>s+Number(e.value),0)/4}
 const half=n=>Math.round(n*2)/2,w1=avg('w0'),w2=avg('w1'),w=w1===null||w2===null?null:half((w1+2*w2)/3),sa=avg('s'),s=sa===null?null:half(sa);
 let overall='평가 대기';if(w!==null&&s!==null&&ranges.every(Boolean)){overall=[0,1].map(i=>half((ranges[0][i]+ranges[1][i]+w+s)/4).toFixed(1)).join('–')}
 document.querySelector('#bands').textContent='Writing '+(w??'대기')+' · Speaking '+(s??'대기')+' · 종합 참고 Band '+overall;
}
window.addEventListener('beforeunload',e=>{if(Object.values(answers).some(a=>Object.keys(a).length)||writing.some(Boolean)||clips.some(Boolean)||recorder){e.preventDefault();e.returnValue=''}});
switchTab(0);
