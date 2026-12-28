/* Sayford Gestão — Planejamento e auditoria 2026-12-28.
 * Projections are intentionally read-only with respect to payments and actual appointments.
 */
'use strict';
function sfValidTime(raw){return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(raw||''));}
function sfDueDate(a,y,m){if(!a?.diaVencimento)return null;return `${y}-${ecPad(m)}-${ecPad(Math.max(1,Math.min(Number(a.diaVencimento)||1,new Date(y,m,0).getDate())))}`;}
function sfMonthBounds(y,m){return {first:new Date(y,m-1,1),last:new Date(y,m,0,23,59,59,999)};}
function sfPlanningBillable(a,y,m){
  const end=ecDayKey(sfMonthBounds(y,m).last);
  return !a.titularId&&!a.segurarCobranca&&Number(a.valorMensal)>0
    &&(!a.cobrarDesde||a.cobrarDesde<=end)&&(!a.dataInicio||a.dataInicio<=end)
    &&(!a.dataEncerramento||a.dataEncerramento>=ecDayKey(sfMonthBounds(y,m).first))
    &&(['Ativo','A iniciar'].includes(a.status)||(a.status==='Pausado'&&a.pausaCobrada));
}
function sfMonthInvoice(model,a,y,m){
  if(a.titularId)return {linked:true,valor:null,vence:null};
  const f=model.db.financeiro.find(x=>x.alunoId===a.id&&Number(x.ano)===y&&Number(x.mes)===m);
  if(f)return {valor:model.valorDoRegistro(f),vence:f.dataVencimento,registro:f};
  return sfPlanningBillable(a,y,m)?{valor:Number(a.valorMensal),vence:sfDueDate(a,y,m),estimado:true}:{valor:null,vence:null,estimado:true};
}
function sfMonthPlan(model,a,y,m,mode='projection'){
  const {first,last}=sfMonthBounds(y,m);
  const actual=ecScheduledInRange(model,a,first,last);
  const official=new Set(actual.map(d=>d.getTime()));
  const projected=mode==='confirmed'?actual:ecScheduledInRange(model,a,first,last,{projection:true});
  // Explicit manual entries in confirmed agenda are also part of projection.
  const map=new Map([...projected,...actual].map(d=>[d.getTime(),d]));
  return {
    aluno:a,y,m,mode,invoice:sfMonthInvoice(model,a,y,m),
    slots:[...map.values()].sort((a,b)=>a-b).map(date=>({date,confirmed:official.has(date.getTime())}))
  };
}
function sfForecast(model,y,m){
  const registered=model.db.financeiro.filter(f=>Number(f.ano)===y&&Number(f.mes)===m);
  const owners=new Set(registered.map(f=>f.alunoId));
  const now=currentMes();const past=y<now.ano||(y===now.ano&&m<now.mes);
  const pending=past?[]:model.db.alunos.filter(a=>sfPlanningBillable(a,y,m)&&!owners.has(a.id));
  return {registered,pending,real:registered.reduce((n,f)=>n+model.valorDoRegistro(f),0),uncreated:pending.reduce((n,a)=>n+Number(a.valorMensal),0)};
}
const sfLongMonth=(y,m)=>new Date(y,m-1,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
function sfMonthMessage(plan){
  const {aluno,y,m,slots,mode,invoice}=plan;
  const label=sfLongMonth(y,m), first=aluno.nome.trim().split(/\s+/)[0]||aluno.nome;
  const heading=mode==='projection'?'Previsão de aulas':'Agenda confirmada';
  const lines=[`Olá, ${first}! Tudo bem?`, '',`${heading} — ${label}`,...slots.map(({date})=>`• ${fmtDayName(date)}, ${fmtDateBR(date)} às ${fmtTimeBR(date)}`), '',`Total: ${slots.length} aula(s)`];
  if(invoice.linked)lines.push('Mensalidade vinculada à cobrança do titular.');
  else if(invoice.valor!==null){lines.push(`Mensalidade${invoice.estimado?' prevista':''}: ${fmtBRL(invoice.valor)}`);if(invoice.vence)lines.push(`Vencimento: ${fmtDate(invoice.vence)}`);}
  else lines.push('Mensalidade a combinar.');
  if(mode==='projection')lines.push('As datas são uma previsão, sujeitas à confirmação do pagamento e a ajustes combinados.');
  return lines.join('\n');
}
(() => {
  const style=document.createElement('style');
  style.textContent=`
  .sf-planning{border:1px solid var(--border);border-radius:10px;background:var(--surface);padding:16px;margin-bottom:16px}
  .sf-planning h3{font-size:17px;margin:0 0 8px}
  .sf-plan-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
  .sf-plan-toolbar input,.sf-plan-toolbar select{width:auto;max-width:100%;min-height:36px}
  .sf-plan-meta{display:flex;gap:14px;flex-wrap:wrap;line-height:1.5;margin:10px 0 14px;font-size:13px}
  .sf-plan-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;margin-top:12px}
  .sf-plan-day{min-height:72px;padding:5px;border:1px solid var(--border);border-radius:5px;min-width:0;background:var(--surface2);color:var(--text);font-size:11px}
  .sf-plan-day.sf-projected{border-color:var(--yellow);background:rgba(255,190,60,.06)}
  .sf-plan-day.sf-confirmed{border-color:var(--accent3);background:rgba(58,255,212,.06)}
  .sf-plan-day.sf-blocked{opacity:.60}
  .sf-plan-day strong{display:block;font-size:13px;margin-bottom:3px}
  .sf-plan-time{display:block;font-size:11px;line-height:1.4;overflow-wrap:anywhere}
  .sf-plan-label{font-size:11px;color:var(--muted);text-align:center}
  .sf-plan-date{font-size:12px;display:flex;gap:8px;justify-content:space-between;border-bottom:1px solid var(--border);padding:6px 0}
  .sf-planning button:focus-visible,.sf-planning input:focus-visible{outline:2px solid var(--accent3);outline-offset:3px}
  .sf-plan-message{width:100%;min-height:150px;resize:vertical;white-space:pre-wrap}
  @media(max-width:560px){.sf-plan-day{min-height:54px;padding:3px}.sf-plan-time{font-size:10px}.sf-plan-label{font-size:9px}.sf-plan-toolbar{gap:5px}.sf-planning{padding:12px}.sf-plan-meta{gap:8px}}
  `;
  document.head.append(style);
  const originalEditor=App.prototype.renderCalendarEditor;
  function controls(model,st){
    const box=document.createElement('div');box.className='sf-plan-toolbar';
    box.innerHTML=`<button class="btn btn-ghost btn-sm" type="button" data-nav="-1" aria-label="Mês anterior">‹</button>
      <label style="display:flex;gap:6px;align-items:center">Mês <input aria-label="Mês de referência" class="form-input" type="month" min="2000-01" max="2100-12" value="${st.ano}-${ecPad(st.mes+1)}"></label>
      <button class="btn btn-ghost btn-sm" type="button" data-nav="1" aria-label="Próximo mês">›</button>
      <button class="btn btn-secondary btn-sm" type="button" data-next>Próximo mês a partir de hoje</button>
      <select aria-label="Tipo de agenda" class="form-input"><option value="projection">Projeção (prévia)</option><option value="confirmed">Agenda confirmada / editar</option></select>`;
    box.querySelector('select').value=st.mode;
    box.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>model.calMes(Number(b.dataset.nav)));
    box.querySelector('input').onchange=e=>{const [y,m]=e.target.value.split('-').map(Number);if(!y||!m||y<2000||y>2100)return;st.ano=y;st.mes=m-1;model.renderCalendarEditor();};
    box.querySelector('[data-next]').onclick=()=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+1);st.ano=d.getFullYear();st.mes=d.getMonth();model.renderCalendarEditor();};
    box.querySelector('select').onchange=e=>{st.mode=e.target.value;model.renderCalendarEditor();};
    return box;
  }
  function statePlan(model){
    const st=model._calState,a=model.getAluno(st.alunoId);
    if(!a)return null;
    const plan=sfMonthPlan(model,a,st.ano,st.mes+1,st.mode);
    // Draft is deliberately temporary; changes never create paid/confirmed lessons.
    const draft=st.drafts?.[ecYmKey(st.ano,st.mes)];
    if(st.mode==='projection'&&draft){plan.slots=draft.map(t=>({date:new Date(t),confirmed:plan.slots.some(s=>s.date.getTime()===t&&s.confirmed)})).sort((a,b)=>a.date-b.date);}
    return plan;
  }
  function planGrid(model,plan,st){
    const start=new Date(plan.y,plan.m-1,1), n=new Date(plan.y,plan.m,0).getDate();
    let html=['DOM','SEG','TER','QUA','QUI','SEX','SÁB'].map(d=>`<div class="sf-plan-label">${d}</div>`).join('');
    for(let i=0;i<start.getDay();i++)html+='<div></div>';
    for(let d=1;d<=n;d++){
      const date=new Date(plan.y,plan.m-1,d),slots=plan.slots.filter(s=>s.date.getDate()===d);
      const blocked=ecDataBloqueada(model,date);
      const cls=slots.length?(slots.every(s=>s.confirmed)?'sf-confirmed':'sf-projected'):blocked?'sf-blocked':'';
      html+=`<button type="button" class="sf-plan-day ${cls}" data-day="${d}" aria-label="Dia ${d}, ${slots.length} aula(s)${blocked?', bloqueado':''}"><strong>${d}</strong>${slots.map(s=>`<span class="sf-plan-time">${fmtTimeBR(s.date)}${s.confirmed?' ✓':''}</span>`).join('')}${blocked&&!slots.length?'<span class="sf-plan-time">Bloq.</span>':''}</button>`;
    }
    const grid=document.createElement('div');grid.className='sf-plan-grid';grid.innerHTML=html;
    grid.querySelectorAll('button').forEach(b=>{b.onclick=()=>{
      if(st.mode!=='projection')return;
      const day=Number(b.dataset.day),existing=plan.slots.filter(s=>s.date.getDate()===day);
      const suggestion=existing.length?existing.map(s=>fmtTimeBR(s.date)).join(', '):(sfValidTime(plan.aluno.recHora)?plan.aluno.recHora:'');
      const raw=prompt('Horários da prévia deste dia (HH:MM, separados por vírgula). Deixe vazio para retirar o dia da prévia.',suggestion);
      if(raw===null)return;
      const values=raw.trim()?raw.split(',').map(s=>s.trim()):[];
      if(values.some(x=>!sfValidTime(x))){model.toast('Use horários válidos, por exemplo 08:30.','error');return;}
      if(ecDataBloqueada(model,new Date(plan.y,plan.m-1,day))&&values.length&&!confirm('Esta data tem um bloqueio. Incluir somente nesta prévia?'))return;
      const times=plan.slots.filter(s=>s.date.getDate()!==day).map(s=>s.date.getTime());
      for(const h of new Set(values)){const [hours,mins]=h.split(':').map(Number);times.push(new Date(plan.y,plan.m-1,day,hours,mins).getTime());}
      st.drafts[ecYmKey(st.ano,st.mes)]=times;model.renderCalendarEditor();
    };});
    return grid;
  }
  App.prototype.gerarAgendaMes=function(alunoId,monthKey){
    const a=this.getAluno(alunoId);if(!a)return;
    const now=new Date(), m=/^\d{4}-\d{2}$/.test(monthKey||'')?monthKey.split('-').map(Number):[now.getFullYear(),now.getMonth()+1];
    this._calState={alunoId,ano:m[0],mes:m[1]-1,minAno:now.getFullYear(),minMes:now.getMonth(),mode:'projection',drafts:{}};
    this.renderCalendarEditor();document.getElementById('modal-agenda-pdf').classList.add('open');
  };
  App.prototype.calMes=function(delta){
    const st=this._calState,d=new Date(st.ano,st.mes+delta,1);if(d.getFullYear()<2000||d.getFullYear()>2100)return;
    st.ano=d.getFullYear();st.mes=d.getMonth();this.renderCalendarEditor();
  };
  App.prototype.renderCalendarEditor=function(){
    const st=this._calState,plan=statePlan(this);if(!plan)return;
    const box=document.getElementById('agenda-pdf-content'), now=currentMes(), isPast=st.ano<now.ano||(st.ano===now.ano&&st.mes+1<now.mes);
    if(st.mode==='confirmed'&&!isPast){
      originalEditor.call(this);box.querySelector('.cal-nav')?.remove();box.prepend(controls(this,st));
    }else{
      box.replaceChildren(controls(this,st));
      const heading=document.createElement('h3');heading.textContent=plan.aluno.nome+' — '+sfLongMonth(plan.y,plan.m);box.append(heading);
      const info=document.createElement('p');info.className='cal-hint';
      info.textContent=st.mode==='projection'?'Prévia: inclui recorrência mesmo sem pagamento, respeita início e bloqueios. Clique nas datas para ajustar apenas a prévia; os ajustes temporários não são salvos na agenda real.':'Mês encerrado: visualização das aulas confirmadas, sem edição.';
      box.append(info);
      const n=plan.slots.filter(s=>s.confirmed).length;
      const summary=document.createElement('div');summary.className='sf-plan-meta';
      summary.innerHTML=`<span><strong>${plan.slots.length}</strong> aulas</span><span><strong>${n}</strong> liberadas</span><span><strong>${plan.slots.length-n}</strong> previstas</span><span>Mensalidade: <strong>${plan.invoice.linked?'Vinculada':plan.invoice.valor===null?'A combinar':fmtBRL(plan.invoice.valor)}</strong>${plan.invoice.estimado&&!plan.invoice.linked?' (prevista)':''}</span>`;
      box.append(summary,planGrid(this,plan,st));
      if(st.mode==='projection'&&st.drafts[ecYmKey(st.ano,st.mes)]){
        const restore=document.createElement('button');restore.className='btn btn-ghost btn-sm';restore.textContent='Repor recorrência original da prévia';restore.onclick=()=>{delete st.drafts[ecYmKey(st.ano,st.mes)];this.renderCalendarEditor()};box.append(restore);
      }
    }
    const actions=document.createElement('div');actions.className='sf-planning';actions.style.marginTop='15px';
    const h=document.createElement('h3');h.textContent='Mensagem para o aluno';actions.append(h);
    const msg=document.createElement('textarea');msg.className='form-input sf-plan-message';msg.setAttribute('aria-label','Mensagem da agenda para WhatsApp');msg.value=sfMonthMessage(plan);actions.append(msg);
    const copy=document.createElement('button');copy.className='btn btn-secondary btn-sm';copy.textContent='Copiar mensagem';copy.onclick=async()=>{try{await navigator.clipboard.writeText(msg.value);this.toast('Mensagem copiada.','success')}catch{msg.focus();msg.select();this.toast('Texto selecionado. Use Copiar.','info')}};
    actions.append(copy);box.append(actions);
    document.getElementById('modal-agenda-pdf-title').textContent=st.mode==='projection'?'PROJETAR MÊS':'AGENDA CONFIRMADA';
  };
  // Clean printable document, independent of the interactive UI and without buttons.
  App.prototype.agenda.imprimirPDF=function(){
    const plan=statePlan(app);if(!plan)return;
    const w=window.open('','_blank');if(!w){app.toast('Permita janelas pop-up ou copie a mensagem.','error');return;}
    const lines=sfMonthMessage(plan).split('\n').map(x=>safeText(x)).join('<br>');
    w.document.write(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Agenda Sayford</title><style>body{font:16px/1.7 system-ui;color:#142726;padding:36px;max-width:680px;margin:auto}h1{font-size:28px}header{border-bottom:3px solid #167d70;margin-bottom:24px}main{padding:14px 0}button{display:none}@media print{body{padding:8px}}</style><header><h1>SAYFORD • AGENDA</h1></header><main>${lines}</main></html>`);w.document.close();setTimeout(()=>w.print(),250);
  };
  // Month-wide view beside the existing confirmed 7/30 day agenda.
  function renderPlanning(model){
    let box=document.getElementById('sf-month-planner');
    if(!box){box=document.createElement('div');box.id='sf-month-planner';box.className='card sf-planning';document.getElementById('page-agenda').querySelector('.page-header').after(box);}
    if(!model._planningMonth){const c=currentMes();model._planningMonth=model.ymKey(c.mes,c.ano);}
    const [y,m]=model._planningMonth.split('-').map(Number);
    const students=model.db.alunos.filter(a=>['Ativo','A iniciar'].includes(a.status));
    const plans=students.map(a=>sfMonthPlan(model,a,y,m));
    const all=plans.flatMap(p=>p.slots.map(s=>({...s,aluno:p.aluno}))).sort((a,b)=>a.date-b.date);
    const conflicts=[];
    for(let i=0;i<all.length;i++){
      const a=all[i],end=a.date.getTime()+Number(a.aluno.recDuracao||60)*60000;
      for(let j=i+1;j<all.length&&all[j].date.getTime()<end;j++){const b=all[j];if(a.aluno.id!==b.aluno.id&&(a.aluno.titularId||a.aluno.id)!==(b.aluno.titularId||b.aluno.id))conflicts.push([a,b]);}
    }
    box.innerHTML=`<h3>Planejamento mensal</h3><div class="sf-plan-toolbar"><input type="month" class="form-input" aria-label="Mês do planejamento" value="${model._planningMonth}"><button class="btn btn-secondary btn-sm" data-next>Próximo mês</button></div><div class="sf-plan-meta"><span><strong>${all.length}</strong> aulas previstas</span><span><strong>${all.filter(x=>x.confirmed).length}</strong> liberadas</span><span><strong>${(all.reduce((n,x)=>n+Number(x.aluno.recDuracao||60),0)/60).toFixed(1)}h</strong> previstas</span><span><strong>${conflicts.length}</strong> coincidências de horário</span></div><p style="font-size:12px;color:var(--muted)">A projeção não confirma pagamento nem libera aulas. Coincidências indicam horários sobrepostos entre titulares diferentes; confira antes de enviar a agenda.</p><div id="sf-plan-students"></div>`;
    box.querySelector('input').onchange=e=>{if(e.target.value){model._planningMonth=e.target.value;renderPlanning(model)}};
    box.querySelector('[data-next]').onclick=()=>{const d=new Date(y,m,1);model._planningMonth=model.ymKey(d.getMonth()+1,d.getFullYear());renderPlanning(model)};
    const list=box.querySelector('#sf-plan-students');
    if(!plans.length)list.textContent='Cadastre um aluno ativo ou a iniciar para projetar o mês.';
    for(const p of plans){const row=document.createElement('div');row.className='sf-plan-date';const label=document.createElement('span');label.textContent=p.aluno.nome+' · '+p.slots.length+' aula(s)';const button=document.createElement('button');button.className='btn btn-ghost btn-xs';button.textContent='Ver / enviar';button.onclick=()=>model.gerarAgendaMes(p.aluno.id,model._planningMonth);row.append(label,button);list.append(row);}
    if(conflicts.length){const details=document.createElement('details');const sum=document.createElement('summary');sum.textContent='Conferir coincidências';details.append(sum);for(const [a,b] of conflicts.slice(0,30)){const p=document.createElement('p');p.textContent=fmtDateBR(a.date)+' '+fmtTimeBR(a.date)+': '+a.aluno.nome+' / '+b.aluno.nome+' ('+fmtTimeBR(b.date)+')';details.append(p)}box.append(details);}
  }
  const baseAgenda=App.prototype.agenda.render;
  App.prototype.agenda.render=function(){renderPlanning(app);return baseAgenda.call(this);};
  // Competence forecast; registered values stay separate from hypothetical amounts.
  function renderForecast(fin){
    let box=document.getElementById('sf-fin-forecast');
    if(!box){box=document.createElement('div');box.id='sf-fin-forecast';box.className='card sf-planning';document.getElementById('fin-stats').after(box);}
    const y=fin.anoSel,m=fin.mesSel,forecast=sfForecast(fin.app,y,m),total=forecast.real+forecast.uncreated;
    box.innerHTML=`<h3>Projeção de faturamento · ${safeText(sfLongMonth(y,m))}</h3><div class="sf-plan-meta"><span>Já lançado: <strong>${fmtBRL(forecast.real)}</strong></span><span>A projetar: <strong>${fmtBRL(forecast.uncreated)}</strong> (${forecast.pending.length} titular(es))</span><span>Total estimado: <strong>${fmtBRL(total)}</strong></span></div><p style="color:var(--muted);font-size:12px">A previsão não é dinheiro recebido. Mensalidades registradas mantêm o valor congelado. Alunos vinculados e cobranças suspensas não são duplicados.</p>`;
    const now=currentMes();
    if(forecast.pending.length&&(y>now.ano||(y===now.ano&&m>=now.mes))){
      const b=document.createElement('button');b.className='btn btn-secondary btn-sm';b.textContent='Gerar cobranças pendentes deste mês';
      b.onclick=()=>{
        const pending=sfForecast(fin.app,y,m).pending;
        if(!pending.length)return;
        if(!confirm(`Criar ${pending.length} cobranças pendentes para ${sfLongMonth(y,m)}? Nenhum pagamento será confirmado.`))return;
        for(const a of pending){if(fin.app.db.financeiro.some(f=>f.alunoId===a.id&&Number(f.ano)===y&&Number(f.mes)===m))continue;const f={id:uid(),alunoId:a.id,mes:m,ano:y,status:'pendente',valorCobrado:Number(a.valorMensal),valorPago:0,dataPagamento:null,dataVencimento:sfDueDate(a,y,m)};f.status=fin.app.statusFinanceiro(f);fin.app.db.financeiro.push(f);}
        fin.app.addLog('Cobranças projetadas de '+nomeMes(m)+'/'+y+' lançadas como pendentes');fin.app.save();fin.mudarMes(0);fin.app.updateNavAlerts();fin.app.toast('Cobranças pendentes lançadas.','success');
      };box.append(b);
    }
  }
  const baseFin=ModFinanceiro.prototype.renderStats;
  ModFinanceiro.prototype.renderStats=function(){baseFin.call(this);renderForecast(this);};
  document.addEventListener('DOMContentLoaded',()=>{
    const filters=document.getElementById('fin-filters');
    for(const [v,label] of [['parcial','Parciais'],['dispensado','Dispensadas']]){
      const b=document.createElement('button');b.className='filter-btn';b.textContent=label;b.onclick=()=>app.financeiro.setFiltro(v,b);filters?.append(b);
    }
  });
})();
