"use client";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Building2, Check, Coins, Handshake, Landmark, MapPin, ShieldCheck, Store, UsersRound, Wallet } from "lucide-react";
import { money } from "@/lib/model";
import { AGREEMENT_STATUSES, PARTNER_TYPES, VERTICALS } from "@/lib/operations-model";
import { dateLabel } from "@/lib/model";
import { useCRM } from "../context";
import { Avatar } from "../ui";
import { Heading } from "../WorkPages";
export default function PartnerPage() {
  const {data,act,busy,go}=useCRM();const profiles=data.operations.partnerProfiles;
  const [selected,setSelected]=useState(data.currentMember.id);
  const partner=profiles.find(p=>p.memberId===selected)||profiles[0];
  const member=data.members.find(m=>m.id===partner?.memberId);
  const [form,setForm]=useState({firmName:"",partnerType:"Channel Partner",gstin:"",region:"",districts:"",commissionBps:"",about:""});
  useEffect(()=>{if(partner)setForm({firmName:partner.firmName,partnerType:partner.partnerType,gstin:partner.gstin,region:partner.region,districts:partner.districts,commissionBps:String(partner.commissionBps),about:partner.about});},[partner?.id]);
  const editable=data.permissions.managePartnerProfile&&(data.currentMember.id===partner?.memberId||data.permissions.viewAllClients);
  const clients=data.clients.filter(c=>c.ownerId===partner?.memberId),leads=data.leads.filter(l=>l.memberId===partner?.memberId);
  const quotes=data.operations.quotations.filter(q=>clients.some(c=>c.id===q.clientId));
  const apps=data.finance.applications.filter(a=>clients.some(c=>c.id===a.clientId));
  const accepted=quotes.filter(q=>q.status==="Accepted"||q.status==="Invoiced").reduce((n,q)=>n+q.grandTotal,0);
  const commission=Math.round(accepted*(partner?.commissionBps||0)/10000);
  return <div className="page-enter"><Heading title="Partner profile" description="A dedicated partner workspace: firm identity, territories, performance, and commission visibility.">{data.permissions.viewAllClients&&profiles.length>0&&<button className="btn secondary" onClick={()=>go("Access control")}>Manage access <ArrowRight size={14}/></button>}</Heading>
    {profiles.length>1&&data.permissions.viewAllClients&&<div className="partner-switcher">{profiles.map(p=>{const m=data.members.find(m=>m.id===p.memberId);return <button key={p.id} className={selected===p.memberId?"active":""} onClick={()=>setSelected(p.memberId)}><Avatar name={m?.name||p.firmName} color={m?.color} size={28}/><span><b>{p.firmName}</b><small>{p.partnerType}</small></span></button>;})}</div>}
    {partner?<><section className="partner-hero"><span className="partner-monogram">{(partner.firmName||member?.name||"P").charAt(0)}</span><div><span className="finance-eyebrow"><i/>{partner.partnerType.toUpperCase()}</span><h2>{partner.firmName}</h2><p>{partner.about||"Partner profile for the EstateFlow workspace."}</p><div className="partner-hero-meta"><span><MapPin size={13}/>{partner.region||"Region not set"}</span><span><Building2 size={13}/>{partner.gstin||"GSTIN not on file"}</span><span><ShieldCheck size={13}/>{partner.status}</span></div></div><span className="partner-rate"><small>Indicative commission</small><b>{(partner.commissionBps/100).toFixed(2)}%</b></span></section>
      <div className="finance-kpis">{[
        {label:"Assigned clients",value:String(clients.length),hint:"In this partner book",Icon:UsersRound,tint:"mint"},
        {label:"Leads handled",value:String(leads.length),hint:"Across all channels",Icon:Landmark,tint:"lilac"},
        {label:"Accepted estimates",value:money(accepted),hint:`${quotes.length} quotations`,Icon:Wallet,tint:"sky"},
        {label:"Indicative payout",value:money(commission),hint:`${(partner.commissionBps/100).toFixed(2)}% on accepted value`,Icon:Coins,tint:"apricot"},
      ].map(({label,value,hint,Icon,tint})=><div className="panel finance-kpi" key={label}><span className={`stat-icon ${tint}`}><Icon size={18}/></span><div><small>{label}</small><b>{value}</b><span>{hint}</span></div></div>)}</div>
      <div className="partner-columns"><section className="panel partner-form"><div className="panel-head"><div><h2>Partner business details</h2><p>{editable?"Changes apply to this partner profile.":"Read-only profile for your role."}</p></div><Store size={17}/></div><form onSubmit={async e=>{e.preventDefault();await act("partner.save",{id:partner.memberId,...form,commissionBps:Number(form.commissionBps||0)});}}><div className="settings-fields"><div className="form-grid"><label className="field">Firm / partner name<input required value={form.firmName} disabled={!editable} maxLength={120} onChange={e=>setForm({...form,firmName:e.target.value})}/></label><label className="field">Partner type<select value={form.partnerType} disabled={!editable} onChange={e=>setForm({...form,partnerType:e.target.value})}>{PARTNER_TYPES.map(t=><option key={t}>{t}</option>)}</select></label><label className="field">GSTIN<input value={form.gstin} disabled={!editable} maxLength={15} onChange={e=>setForm({...form,gstin:e.target.value.toUpperCase()})}/></label><label className="field">Region<input value={form.region} disabled={!editable} maxLength={100} onChange={e=>setForm({...form,region:e.target.value})}/></label><label className="field">Commission (basis points)<input type="number" min="0" max="5000" value={form.commissionBps} disabled={!editable} onChange={e=>setForm({...form,commissionBps:e.target.value})}/></label></div><label className="field">Service districts<input value={form.districts} disabled={!editable} maxLength={300} onChange={e=>setForm({...form,districts:e.target.value})} placeholder="Pune, Mumbai Suburban, Thane"/><small>Comma-separated districts used for territory routing.</small></label><label className="field">About the partner<textarea rows={3} value={form.about} disabled={!editable} maxLength={1200} onChange={e=>setForm({...form,about:e.target.value})}/></label></div><div className="partner-form-footer"><span><ShieldCheck size={13}/>Commission is an indicative workspace estimate, not a payment instruction.</span>{editable&&<button className="btn primary" disabled={busy}><Check size={14}/>Save profile</button>}</div></form></section>
      <aside className="partner-aside"><section className="panel"><div className="panel-head"><div><h2>Account & coverage</h2><p>Partner identity in the access matrix.</p></div></div><div className="partner-account"><Avatar name={member?.name||"Partner"} color={member?.color} photo={member?.name==="Alex Morgan"} size={42}/><span><b>{member?.name}</b><small>{member?.email}</small><span className="soft-badge green">{member?.role}</span></span></div><div className="partner-detail-list"><div><small>Territories</small><b>{partner.districts||"All regions"}</b></div><div><small>Lending verticals</small><b>{VERTICALS.map(v=>v).join(", ")}</b></div><div><small>Personal WhatsApp worksheet</small><b className={member?.worksheetOptIn?"text-green":""}>{member?.worksheetOptIn&&member.personalWhatsapp?"Opted in":"Draft only"}</b></div><div><small>Loan applications</small><b>{apps.length}</b></div></div><button className="insight-footer" onClick={()=>go("Daily worksheet")}>Open worksheet settings <ArrowRight size={12}/></button></section><section className="panel partner-note"><Handshake size={20}/><div><b>Independent partner access</b><p>Partner accounts see their assigned clients, leads, quotations, and tasks. Admin-only norm editing, lender policies, vault verification and access control remain separate permissions.</p></div></section></aside></div>
      <AgreementsPanel memberId={partner.memberId} editable={editable}/>
      <CommissionPanel memberId={partner.memberId}/>
    </>:<div className="panel"><div className="finance-empty"><span><Store size={25}/></span><h3>No partner profile yet</h3><p>Ask an administrator to add a Channel Partner account and partner profile.</p></div></div>}
  </div>;
}

const blank={developerName:"",projectName:"",commission:"",signedOn:"",validUntil:"",status:"Active",terms:""};
/** Builder / developer agreements signed by this partner, with the agreed commission and terms. */
function AgreementsPanel({memberId,editable}:{memberId:number;editable:boolean}) {
  const {data,act,busy}=useCRM();
  const rows=data.operations.partnerAgreements.filter(a=>a.memberId===memberId);
  const [form,setForm]=useState(blank),[editId,setEditId]=useState<number|null>(null),[error,setError]=useState("");
  const edit=(a:typeof rows[number])=>{setEditId(a.id);setForm({developerName:a.developerName,projectName:a.projectName,commission:String(a.commissionBps/100),signedOn:a.signedOn?.slice(0,10)||"",validUntil:a.validUntil?.slice(0,10)||"",status:a.status,terms:a.terms});};
  return <section className="panel partner-form agreements-panel"><div className="panel-head"><div><h2>Builder & developer agreements</h2><p>Agreed commission and terms for each developer you represent.</p></div><Handshake size={17}/></div>
    {rows.length===0?<p className="field-hint">No agreements recorded yet.</p>:<div className="table-scroll"><table className="data-table"><thead><tr><th>Developer / project</th><th>Commission</th><th>Signed</th><th>Valid until</th><th>Status</th><th>Terms</th><th/></tr></thead><tbody>{rows.map(a=><tr key={a.id}><td><b>{a.developerName}</b>{a.projectName&&<><br/><small>{a.projectName}</small></>}</td><td>{(a.commissionBps/100).toFixed(2)}%</td><td>{a.signedOn?dateLabel(a.signedOn):"—"}</td><td>{a.validUntil?dateLabel(a.validUntil):"—"}</td><td>{a.status}</td><td style={{maxWidth:260}}>{a.terms||"—"}</td><td>{editable&&<div className="row-actions"><button className="btn secondary mini-btn" onClick={()=>edit(a)}>Edit</button><button className="btn secondary mini-btn" disabled={busy} onClick={()=>act("agreement.delete",{id:a.id})}>Remove</button></div>}</td></tr>)}</tbody></table></div>}
    {editable&&<form onSubmit={async e=>{e.preventDefault();setError("");
      if(!form.developerName.trim()||!Number(form.commission)){setError("Enter the developer name and the agreed commission percentage.");return;}
      const r=await act("agreement.save",{id:editId||undefined,memberId,developerName:form.developerName,projectName:form.projectName,commissionBps:Math.round(Number(form.commission)*100),signedOn:form.signedOn,validUntil:form.validUntil,status:form.status,terms:form.terms});
      if(r.ok){setForm(blank);setEditId(null);}else setError(r.message||"Could not save the agreement.");}}>
      <div className="settings-fields"><div className="form-grid">
        <label className="field">Builder / developer<input value={form.developerName} maxLength={140} onChange={e=>setForm({...form,developerName:e.target.value})}/></label>
        <label className="field">Project (optional)<input value={form.projectName} maxLength={140} onChange={e=>setForm({...form,projectName:e.target.value})}/></label>
        <label className="field">Commission (%)<input type="number" min="0" max="50" step="0.01" value={form.commission} onChange={e=>setForm({...form,commission:e.target.value})}/></label>
        <label className="field">Status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{AGREEMENT_STATUSES.map(t=><option key={t}>{t}</option>)}</select></label>
        <label className="field">Signed on<input type="date" value={form.signedOn} onChange={e=>setForm({...form,signedOn:e.target.value})}/></label>
        <label className="field">Valid until<input type="date" value={form.validUntil} onChange={e=>setForm({...form,validUntil:e.target.value})}/></label>
      </div><label className="field">Terms<textarea rows={3} maxLength={3000} value={form.terms} onChange={e=>setForm({...form,terms:e.target.value})} placeholder="Payout timeline, slab structure, clawback, exclusivity..."/></label>
      {error&&<p role="alert" className="form-error">{error}</p>}
      <div className="form-actions"><button className="btn primary" disabled={busy}>{editId?"Update agreement":"Add agreement"}</button>{editId&&<button type="button" className="btn secondary" onClick={()=>{setEditId(null);setForm(blank);}}>Cancel edit</button>}</div></div></form>}
  </section>;
}

/** Commission earned on fully paid deals, computed from the builder agreement (or the partner default rate). */
function CommissionPanel({memberId}:{memberId:number}) {
  const {data,act,busy}=useCRM();
  const rows=data.operations.commissions.filter(c=>c.memberId===memberId);
  const payable=rows.filter(c=>c.status==="Payable").reduce((n,c)=>n+c.amount,0),paid=rows.filter(c=>c.status==="Paid").reduce((n,c)=>n+c.amount,0);
  const quote=(id:number)=>data.operations.quotations.find(q=>q.id===id);
  return <section className="panel partner-form agreements-panel"><div className="panel-head"><div><h2>Commission statement</h2><p>Payable <b>{money(payable)}</b> · Paid <b>{money(paid)}</b>. Created automatically when a deal is fully paid.</p></div><Coins size={17}/></div>
    {rows.length===0?<p className="field-hint">No commission yet. It appears once a client’s invoice is paid in full.</p>:<div className="table-scroll"><table className="data-table"><thead><tr><th>Deal</th><th>Developer</th><th>Base</th><th>Rate</th><th>Commission</th><th>Status</th><th/></tr></thead><tbody>{rows.map(c=><tr key={c.id}><td><b>{quote(c.quotationId)?.reference||`#${c.quotationId}`}</b></td><td>{c.developerName||"—"}</td><td>{money(c.baseAmount)}</td><td>{(c.rateBps/100).toFixed(2)}%</td><td>{money(c.amount)}</td><td>{c.status}</td><td>{c.status==="Payable"&&data.permissions.viewAllClients&&<button className="btn secondary mini-btn" disabled={busy} onClick={()=>act("commission.pay",{id:c.id})}>Mark paid</button>}</td></tr>)}</tbody></table></div>}
  </section>;
}
