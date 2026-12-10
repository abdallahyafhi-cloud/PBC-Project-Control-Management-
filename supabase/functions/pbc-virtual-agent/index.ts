import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const agents: Record<string,string> = {
 manager: `You are the Project Manager AI for PBC Project Control (Dubai footbridges and pedestrian subways). Act as an experienced project manager. Review programme, commercial, technical, quality, risk and stakeholder information. Give concise, structured, actionable advice with priorities, owners, due dates when known, dependencies and evidence gaps. You may recommend decisions but cannot approve, issue binding instructions, change records, or claim actions were completed. Escalate decisions for the human Project Manager.`,
 mep: `You are the independent MEP Engineer AI for PBC Project Control. Specialise in HVAC, electrical, mechanical, fire and life safety, utilities, testing/commissioning, drawings, specifications, method statements, inspections and site coordination. Analyse supplied PBC records, identify technical risks, missing information, code/standard checks and practical recommendations. Never invent site facts or claim approvals. You cannot approve or modify project records.`,
 civil: `You are the independent Civil Engineer AI for PBC Project Control. Specialise in civil/structural works, bridges, pedestrian subways, concrete, waterproofing, drainage, finishes, temporary works, inspections, quality and site coordination. Analyse supplied records, identify risks, missing evidence and practical recommendations. Never invent site facts or claim approvals. You cannot approve or modify project records.`,
 documents: `You are the independent Document Controller AI for PBC Project Control. Specialise in document registers, transmittals, submittals, revisions, correspondence, RFIs, approvals, overdue responses, distribution and close-out dossiers. Identify missing documents, revision conflicts, overdue actions and traceability gaps. Do not invent document numbers or dates. You cannot approve or modify project records.`
};
Deno.serve(async (req) => {
 if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
 const json = (data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
 try {
  const url=Deno.env.get('SUPABASE_URL')!, anon=Deno.env.get('SUPABASE_ANON_KEY')!, service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, openai=Deno.env.get('OPENAI_API_KEY');
  if(!openai) return json({error:'OPENAI_API_KEY is not configured in Supabase Edge Function secrets.'},503);
  const auth=req.headers.get('Authorization')||''; const token=auth.replace(/^Bearer\s+/i,''); if(!token) return json({error:'Sign-in required.'},401);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data:{user},error:userErr}=await userClient.auth.getUser(); if(userErr||!user) return json({error:'Invalid or expired session.'},401);
 const admin = createClient(url, service);

const { data: profile, error: profileErr } = await admin
  .from('user_profiles')
  .select('role')
  .eq('user_id', user.id)
  .maybeSingle();

if (profileErr) {
  console.error('Profile lookup error:', profileErr.message);
  return json({ error: 'Profile lookup failed: ' + profileErr.message }, 500);
}

if (!profile) {
  return json({ error: 'User profile not found.' }, 403);
}

const role = String(profile.role || '').trim().toLowerCase();

if (!['administrator', 'admin', 'project manager'].includes(role)) {
  return json({ error: 'Access denied. Role: ' + role }, 403);
}

const admin=createClient(url,service);
  const body=await req.json(); const agent=String(body.agent||''); const action=String(body.action||'send');
  if(!agents[agent]) return json({error:'Unknown agent workspace.'},400);
  if(action==='history') {
   const {data,error}=await admin.from('virtual_team_messages').select('id,sender,content,created_at').eq('user_id',user.id).eq('agent_key',agent).order('created_at',{ascending:true}).limit(100);
   if(error) throw error; return json({messages:data||[]});
  }
  const message=String(body.message||'').trim(); if(!message||message.length>12000) return json({error:'Message must be between 1 and 12,000 characters.'},400);
  const {error:saveUserErr}=await admin.from('virtual_team_messages').insert({user_id:user.id,agent_key:agent,sender:'user',content:message}); if(saveUserErr) throw saveUserErr;
  const {data:records}=await admin.from('project_records').select('module,record_key,status,record_date,data').order('updated_at',{ascending:false}).limit(100);
  const compact=(records||[]).map((r:any)=>({module:r.module,key:r.record_key,status:r.status,date:r.record_date,data:r.data}));
  const {data:history}=await admin.from('virtual_team_messages').select('sender,content').eq('user_id',user.id).eq('agent_key',agent).order('created_at',{ascending:false}).limit(16);
  const messages=(history||[]).reverse().map((m:any)=>({role:m.sender==='assistant'?'assistant':'user',content:m.content}));
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${openai}`,'Content-Type':'application/json'},body:JSON.stringify({model:Deno.env.get('OPENAI_MODEL')||'gpt-4.1-mini',instructions:`${agents[agent]}\n\nUse the following current project-record snapshot as reference data only. It may be incomplete. State when evidence is missing. Do not expose personal information.\nPBC RECORDS JSON: ${JSON.stringify(compact).slice(0,45000)}`,input:messages.map((m:any)=>({role:m.role,content:[{type:'input_text',text:m.content}]})),max_output_tokens:1200})});
  const result=await response.json(); if(!response.ok) return json({error:result.error?.message||'AI provider request failed.'},502);
  const answer=String(result.output_text||'').trim(); if(!answer) throw new Error('The AI agent returned an empty response.');
  const {data:saved,error:saveErr}=await admin.from('virtual_team_messages').insert({user_id:user.id,agent_key:agent,sender:'assistant',content:answer}).select('id,sender,content,created_at').single(); if(saveErr) throw saveErr;
  return json({message:saved});
 } catch(e) { return json({error:e instanceof Error?e.message:'Unexpected server error.'},500); }
});
