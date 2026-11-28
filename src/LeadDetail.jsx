import { useState, useEffect } from "react";
import { supabase } from "./supabase";
import ActivityLog from "./ActivityLog.jsx";
import StageHistory from "./StageHistory.jsx";
import AddFollowUpModal from "./AddFollowUpModal.jsx";
import TransferLeadOwnerModal from "./TransferLeadOwnerModal.jsx";
import { LENDERS, LENDER_STATUS, getLenderStatus, LenderStatusModal } from "./lenderStatus.jsx";
import { PreSalesModal, PreSalesSection } from "./PreSales.jsx";
import { getExtraFields, websiteHref } from "./leadFields.js";

const STATUS_META = {
  LEAD_CREATED:     {label:"Lead Created",    color:"#64748b", bg:"#f1f5f9"},
  DOCS_REQUESTED:   {label:"Docs Requested",  color:"#0891b2", bg:"#ecfeff"},
  MGMT_VETTED:      {label:"Demo Booked",     color:"#2563eb", bg:"#eff6ff"},
  PROPOSAL_SHARED:  {label:"Proposal Shared", color:"#b45309", bg:"#fef3c7"},
  MOU_IN_PROGRESS:  {label:"MOU In Progress", color:"#7c3aed", bg:"#f5f3ff"},
  COMPLETED:        {label:"Onboarded",       color:"#15803d", bg:"#f0fdf4"},
  REJECTED:         {label:"Rejected",        color:"#b91c1c", bg:"#fee2e2"},
  COLD:             {label:"Cold",            color:"#334155", bg:"#e2e8f0"},
};

function Badge({status}){
  const m=STATUS_META[status]||STATUS_META.LEAD_CREATED;
  return <span style={{display:"inline-flex",alignItems:"center",padding:"4px 10px",borderRadius:20,fontSize:11,fontWeight:600,whiteSpace:"nowrap",background:m.bg,color:m.color}}>{m.label}</span>;
}

export default function LeadDetail({leadId,currentUser,onBack,onRefresh}){
  const [lead,setLead]=useState(null);
  const [loading,setLoading]=useState(true);
  const [showRejectModal,setShowRejectModal]=useState(false);
  const [rejectionReason,setRejectionReason]=useState("");
  const [rejecting,setRejecting]=useState(false);
  const [showFollowUpModal,setShowFollowUpModal]=useState(false);
  const [showTransferModal,setShowTransferModal]=useState(false);
  const [showStatusModal,setShowStatusModal]=useState(false);
  const [newStatus,setNewStatus]=useState("");
  const [lenderModal,setLenderModal]=useState(null);
  const [presales,setPresales]=useState(null);
  const [showPreSales,setShowPreSales]=useState(false);

  const setLenderStatus=async(lender,value)=>{
    try{
      const {error}=await supabase.from("leads").update({[lender.column]:value}).eq("id",leadId);
      if(error)throw error;
      setLead({...lead,[lender.column]:value});
      setLenderModal(null);
      if(onRefresh)onRefresh();
    }catch(err){
      console.error("Error updating lender status:",err);
      alert("Failed to update "+lender.label+" status");
    }
  };

  useEffect(()=>{
    loadLead();
  },[leadId]);

  const loadLead=async()=>{
    setLoading(true);
    try{
      const {data}=await supabase.from("leads").select("*, users!leads_created_by_fkey(name,email,role)").eq("id",leadId).single();
      setLead(data);
      await loadPresales();
    }catch(err){
      console.error("Error loading lead:",err);
    }finally{
      setLoading(false);
    }
  };

  const loadPresales=async()=>{
    const {data,error}=await supabase.from("lead_presales").select("*, users!lead_presales_created_by_fkey(name)").eq("lead_id",leadId).maybeSingle();
    if(error)console.error("Error loading pre-sales details:",error);
    setPresales(data||null);
  };

  const changeStatus=async()=>{
    if(!newStatus){
      alert("Please select a status");
      return;
    }

    try{
      const {error}=await supabase.from("leads").update({
        status:newStatus,
      }).eq("id",leadId);

      if(error)throw error;

      setLead({...lead,status:newStatus});
      setShowStatusModal(false);
      setNewStatus("");

      if(onRefresh)onRefresh();
    }catch(err){
      console.error("Error changing status:",err);
      alert("Failed to change status");
    }
  };

  const rejectLead=async()=>{
    if(!rejectionReason.trim()){
      alert("Please enter rejection reason");
      return;
    }

    setRejecting(true);
    try{
      const {error}=await supabase.from("leads").update({
        status:"REJECTED",
        rejection_reason:rejectionReason,
        rejected_at:new Date().toISOString(),
        rejected_by:currentUser.id,
      }).eq("id",leadId);

      if(error)throw error;

      if(onRefresh)onRefresh();

      setTimeout(()=>onBack(),500);
    }catch(err){
      console.error("Error rejecting lead:",err);
      alert("Failed to reject lead");
    }finally{
      setRejecting(false);
    }
  };

  if(loading)return <div style={{padding:20,textAlign:"center",color:"#94a3b8"}}>Loading...</div>;
  if(!lead)return <div style={{padding:20,color:"#ef4444"}}>Lead not found</div>;

  const isManagement=currentUser.role==="Management";
  const canChangeStatus=isManagement||lead.created_by===currentUser.id;
  const extraFields=getExtraFields(lead,LENDERS.map(l=>l.column));

  return(
    <div>
      {/* Header */}
      <button onClick={onBack} style={{background:"none",border:"none",cursor:"pointer",color:"#2563eb",fontSize:13,marginBottom:16,display:"flex",alignItems:"center",gap:4,padding:0,fontFamily:"inherit"}}>← Back to Pipeline</button>

      <div style={{background:"#fff",borderRadius:10,border:"1px solid #e2e8f0",padding:24}}>
        {/* Title and Status */}
        <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:24}}>
          <div>
            <h1 style={{fontSize:24,fontWeight:700,color:"#1e293b",margin:"0 0 8px"}}>{lead.name}</h1>
            {lead.legal_name&&lead.legal_name!==lead.name&&<p style={{fontSize:13,color:"#64748b",margin:0}}>Legal: {lead.legal_name}</p>}
            {lead.website&&<a href={websiteHref(lead.website)} target="_blank" rel="noopener noreferrer" style={{display:"inline-block",marginTop:6,fontSize:13,color:"#2563eb",textDecoration:"none",wordBreak:"break-all"}}>{lead.website}</a>}
          </div>
          <Badge status={lead.status}/>
        </div>

        {/* Lead Info Grid */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:24,marginBottom:24}}>
          {/* Left Column */}
          <div>
            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Organization Type</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.org_type||"--"}</p>
            </div>

            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Industry</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.industry||"--"}</p>
            </div>

            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Source</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.source||"--"}</p>
            </div>

            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Contact Person</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.contact_name||"--"}</p>
              {lead.contact_email&&<p style={{fontSize:12,color:"#64748b",margin:"2px 0 0"}}>{lead.contact_email}</p>}
              {lead.contact_phone&&<p style={{fontSize:12,color:"#64748b",margin:"2px 0 0"}}>{lead.contact_phone}</p>}
            </div>
          </div>

          {/* Right Column */}
          <div>
            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Turnover</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.turnover||"--"}</p>
            </div>

            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Number of Students</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.num_students||"--"}</p>
            </div>

            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>State</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.state||"--"}</p>
            </div>

            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Current Owner</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{lead.users?.name||"Unknown"}</p>
              {lead.users?.email&&<p style={{fontSize:12,color:"#64748b",margin:"2px 0 0"}}>{lead.users.email}</p>}
            </div>

            <div style={{marginBottom:16}}>
              <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>Created On</label>
              <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0"}}>{new Date(lead.created_at).toLocaleDateString("en-IN")}</p>
            </div>

            {lead.next_followup_date&&(
              <div style={{marginBottom:16,background:"#fef3c7",border:"1px solid #fcd34d",borderRadius:6,padding:12}}>
                <label style={{fontSize:10,fontWeight:600,color:"#92400e",textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:4}}>📅 Next Follow-up</label>
                <p style={{fontSize:14,fontWeight:600,color:"#b45309",margin:0}}>
                  {new Date(lead.next_followup_date).toLocaleDateString("en-IN")} at {lead.next_followup_time}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Every other field the API returns for this lead */}
        {extraFields.length>0&&(
          <div style={{borderTop:"1px solid #e2e8f0",paddingTop:20,marginBottom:24}}>
            <h2 style={{fontSize:13,fontWeight:700,color:"#1e293b",margin:"0 0 16px"}}>More details</h2>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 24px"}}>
              {extraFields.map(f=>(
                <div key={f.key} style={{marginBottom:16}}>
                  <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px"}}>{f.label}</label>
                  <p style={{fontSize:14,fontWeight:600,color:"#1e293b",margin:"4px 0 0",wordBreak:"break-word"}}>{f.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Notes */}
        {lead.notes&&(
          <div style={{background:"#f8fafc",border:"1px solid #e2e8f0",borderRadius:8,padding:16,marginBottom:24}}>
            <label style={{fontSize:10,fontWeight:600,color:"#475569",textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:8}}>Notes</label>
            <p style={{fontSize:13,color:"#1e293b",margin:0,whiteSpace:"pre-wrap"}}>{lead.notes}</p>
          </div>
        )}

        {/* Rejection Reason (if rejected) */}
        {lead.status==="REJECTED"&&lead.rejection_reason&&(
          <div style={{background:"#fee2e2",border:"1px solid #fca5a5",borderRadius:8,padding:16,marginBottom:24}}>
            <label style={{fontSize:10,fontWeight:600,color:"#991b1b",textTransform:"uppercase",letterSpacing:".4px",display:"block",marginBottom:8}}>Rejection Reason</label>
            <p style={{fontSize:13,color:"#991b1b",margin:0,whiteSpace:"pre-wrap"}}>{lead.rejection_reason}</p>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{display:"flex",gap:12,paddingTop:20,borderTop:"1px solid #e2e8f0",flexWrap:"wrap"}}>
          {/* Pre-sales: opens the discovery-call form once; afterwards it is disabled and the details show below */}
          <button
            onClick={()=>setShowPreSales(true)}
            disabled={!!presales}
            title={presales?"Pre-sales details are already captured for this lead":"Capture the discovery call details"}
            style={{background:presales?"#e2e8f0":"#0f766e",color:presales?"#94a3b8":"#fff",border:"none",borderRadius:6,padding:"10px 20px",fontSize:13,fontWeight:600,cursor:presales?"not-allowed":"pointer",fontFamily:"inherit"}}
          >{presales?"✓ Pre-sales done":"📞 Pre-sales"}</button>

          {isManagement&&(
            <>
              {/* Show Reject button if not already rejected/completed */}
              {lead.status!=="REJECTED"&&lead.status!=="COMPLETED"&&(
                <button 
                  onClick={()=>setShowRejectModal(true)}
                  style={{background:"#fee2e2",color:"#b91c1c",border:"none",borderRadius:6,padding:"10px 20px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
                >Reject Lead</button>
              )}

              {/* Transfer Owner button */}
              <button 
                onClick={()=>setShowTransferModal(true)}
                style={{background:"#f59e0b",color:"#fff",border:"none",borderRadius:6,padding:"10px 20px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
              >👤 Transfer Owner</button>
            </>
          )}

          {/* Change Status button - Management, or the user who owns this lead */}
          {canChangeStatus&&(
            <button
              onClick={()=>setShowStatusModal(true)}
              style={{background:"#8b5cf6",color:"#fff",border:"none",borderRadius:6,padding:"10px 20px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
            >🔄 Change Status</button>
          )}

          {/* Lender status buttons - available to all */}
          {LENDERS.map(ld=>{
            const m=LENDER_STATUS[getLenderStatus(lead,ld)];
            return(
              <button key={ld.key}
                onClick={()=>setLenderModal(ld)}
                title={m.label}
                style={{background:m.bg,color:m.color,border:"1px solid "+m.color,borderRadius:6,padding:"10px 20px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
              >{m.icon} {ld.label} Status</button>
            );
          })}

          {/* Add Follow-up button - available to all */}
          {lead.status!=="REJECTED"&&lead.status!=="COMPLETED"&&(
            <button 
              onClick={()=>setShowFollowUpModal(true)}
              style={{background:"#7c3aed",color:"#fff",border:"none",borderRadius:6,padding:"10px 20px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
            >📅 Add Follow-up</button>
          )}

          <button 
            onClick={onBack}
            style={{background:"#fff",color:"#475569",border:"1px solid #e2e8f0",borderRadius:6,padding:"10px 20px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit",marginLeft:"auto"}}
          >Close</button>
        </div>
      </div>

      {/* Pre-sales details, once captured */}
      {presales&&(
        <div style={{marginTop:24}}>
          <PreSalesSection presales={presales}/>
        </div>
      )}

      {/* Pre-sales Modal */}
      {showPreSales&&(
        <PreSalesModal
          leadId={lead.id}
          currentUser={currentUser}
          onClose={()=>setShowPreSales(false)}
          onSaved={loadPresales}
        />
      )}

      {/* Stage History */}
      <div style={{marginTop:24}}>
        <StageHistory leadId={lead.id} refreshKey={lead.status}/>
      </div>

      {/* Activity Log */}
      <div style={{marginTop:24}}>
        <ActivityLog type="lead" recordId={lead.id} currentUser={currentUser}/>
      </div>

      {/* Follow-up Modal */}
      {showFollowUpModal&&(
        <AddFollowUpModal 
          type="lead" 
          recordId={lead.id} 
          currentUser={currentUser}
          onClose={()=>setShowFollowUpModal(false)}
          onSuccess={()=>{loadLead();if(onRefresh)onRefresh();}}
        />
      )}

      {/* Transfer Owner Modal */}
      {showTransferModal&&(
        <TransferLeadOwnerModal 
          leadId={lead.id}
          currentOwner={lead.created_by}
          onClose={()=>setShowTransferModal(false)}
          onSuccess={()=>{loadLead();if(onRefresh)onRefresh();}}
        />
      )}

      {/* Lender Status Modal */}
      {lenderModal&&(
        <LenderStatusModal
          lender={lenderModal}
          current={getLenderStatus(lead,lenderModal)}
          onSelect={v=>setLenderStatus(lenderModal,v)}
          onClose={()=>setLenderModal(null)}
        />
      )}

      {/* Change Status Modal */}
      {showStatusModal&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000}}>
          <div style={{background:"#fff",borderRadius:10,padding:24,maxWidth:400,width:"90%",boxShadow:"0 10px 25px rgba(0,0,0,0.2)"}}>
            <h2 style={{fontSize:16,fontWeight:700,color:"#1e293b",margin:"0 0 16px"}}>Change Lead Status</h2>
            
            <div style={{marginBottom:20}}>
              <label style={{display:"block",fontSize:12,fontWeight:600,color:"#475569",marginBottom:8}}>Select New Status</label>
              <select 
                value={newStatus}
                onChange={e=>setNewStatus(e.target.value)}
                style={{width:"100%",border:"1px solid #e2e8f0",borderRadius:6,padding:"10px",fontSize:13,fontFamily:"inherit",boxSizing:"border-box",outline:"none"}}
              >
                <option value="">-- Select Status --</option>
                <option value="LEAD_CREATED">Lead Created</option>
                <option value="DOCS_REQUESTED">Docs Requested</option>
                <option value="MGMT_VETTED">Demo Booked</option>
                <option value="PROPOSAL_SHARED">Proposal Shared</option>
                <option value="MOU_IN_PROGRESS">MOU In Progress</option>
                <option value="COMPLETED">Onboarded</option>
                <option value="COLD">Cold</option>
              </select>
            </div>

            <div style={{display:"flex",gap:12}}>
              <button 
                onClick={changeStatus}
                style={{flex:1,background:"#8b5cf6",color:"#fff",border:"none",borderRadius:6,padding:"10px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
              >Change Status</button>
              <button 
                onClick={()=>{setShowStatusModal(false);setNewStatus("");}}
                style={{flex:1,background:"#fff",color:"#475569",border:"1px solid #e2e8f0",borderRadius:6,padding:"10px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
              >Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {showRejectModal&&(
        <div style={{position:"fixed",top:0,left:0,right:0,bottom:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000}}>
          <div style={{background:"#fff",borderRadius:10,padding:24,maxWidth:400,width:"90%",boxShadow:"0 10px 25px rgba(0,0,0,0.2)"}}>
            <h2 style={{fontSize:16,fontWeight:700,color:"#1e293b",margin:"0 0 16px"}}>Reject Lead</h2>
            <p style={{fontSize:13,color:"#64748b",margin:"0 0 16px"}}>Are you sure you want to reject this lead? Please provide a reason.</p>
            
            <textarea 
              value={rejectionReason}
              onChange={e=>setRejectionReason(e.target.value)}
              placeholder="Rejection reason..."
              style={{width:"100%",border:"1px solid #e2e8f0",borderRadius:6,padding:"12px",fontSize:13,fontFamily:"inherit",boxSizing:"border-box",minHeight:80,marginBottom:16,outline:"none"}}
            />

            <div style={{display:"flex",gap:12}}>
              <button 
                onClick={rejectLead}
                disabled={rejecting}
                style={{flex:1,background:"#ef4444",color:"#fff",border:"none",borderRadius:6,padding:"10px",fontSize:13,fontWeight:600,cursor:rejecting?"not-allowed":"pointer",opacity:rejecting?0.5:1,fontFamily:"inherit"}}
              >{rejecting?"Rejecting...":"Confirm Rejection"}</button>
              <button 
                onClick={()=>{setShowRejectModal(false);setRejectionReason("");}}
                style={{flex:1,background:"#fff",color:"#475569",border:"1px solid #e2e8f0",borderRadius:6,padding:"10px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
              >Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
