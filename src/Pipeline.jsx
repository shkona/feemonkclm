import { useState, useEffect } from "react";
import { supabase } from "./supabase";
import { LENDERS, LENDER_STATUS, LENDER_FILTER_STATUSES, getLenderStatus, LenderIcon } from "./lenderStatus.jsx";

const STATUS_META = {
  LEAD_CREATED:     {label:"Lead Created",    color:"#64748b", bg:"#f1f5f9", step:1},
  DOCS_REQUESTED:   {label:"Docs Requested",  color:"#0891b2", bg:"#ecfeff", step:2},
  MGMT_VETTED:      {label:"Demo Booked",     color:"#2563eb", bg:"#eff6ff", step:3},
  PROPOSAL_SHARED:  {label:"Proposal Shared", color:"#b45309", bg:"#fef3c7", step:4},
  MOU_IN_PROGRESS:  {label:"MOU In Progress", color:"#7c3aed", bg:"#f5f3ff", step:5},
  COMPLETED:        {label:"Onboarded",       color:"#15803d", bg:"#f0fdf4", step:6},
  REJECTED:         {label:"Rejected",        color:"#b91c1c", bg:"#fee2e2", step:0},
  COLD:             {label:"Cold",            color:"#334155", bg:"#e2e8f0", step:0},
};

function Badge({status}){
  const m=STATUS_META[status]||STATUS_META.LEAD_CREATED;
  return <span style={{display:"inline-flex",alignItems:"center",padding:"3px 9px",borderRadius:20,fontSize:11,fontWeight:600,whiteSpace:"nowrap",background:m.bg,color:m.color}}>{m.label}</span>;
}

export default function Pipeline({currentUser,onSelectLead,refreshKey}){
  const [leads,setLeads]=useState([]);
  const [loading,setLoading]=useState(true);
  const [filterStatus,setFilterStatus]=useState("ALL");
  const [filterUser,setFilterUser]=useState("");
  const [filterFromDate,setFilterFromDate]=useState("");
  const [filterToDate,setFilterToDate]=useState("");
  const [filterLender,setFilterLender]=useState("");
  const [users,setUsers]=useState([]);
  const [search,setSearch]=useState("");
  const [showSuggest,setShowSuggest]=useState(false);
  const [sort,setSort]=useState({key:"date",dir:"desc"});

  useEffect(()=>{
    loadLeads();
  },[refreshKey]);

  useEffect(()=>{
    if(currentUser.role==="Management")loadUsers();
  },[]);

  const loadLeads=async()=>{
    setLoading(true);
    try{
      let q=supabase.from("leads").select("*, users!leads_created_by_fkey(name,role)").order("created_at",{ascending:false});
      if(currentUser.role!=="Management")q=q.eq("created_by",currentUser.id);
      const {data}=await q;
      setLeads(data||[]);
    }catch(err){
      console.error("Error loading leads:",err);
    }finally{
      setLoading(false);
    }
  };

  const loadUsers=async()=>{
    try{
      const {data}=await supabase.from("users").select("*").order("name");
      setUsers(data||[]);
    }catch(err){
      console.error("Error loading users:",err);
    }
  };

  const query=search.trim().toLowerCase();
  const matchesSearch=l=>!query||[l.name,l.legal_name,l.contact_name,l.contact_email,l.website].some(v=>v&&String(v).toLowerCase().includes(query));

  // Suggestions look across every lead you can see, ignoring the other filters, so a lead can always be found and opened
  const suggestions=query?leads.filter(matchesSearch).sort((a,b)=>(a.name||"").localeCompare(b.name||"",undefined,{sensitivity:"base"})).slice(0,8):[];

  const toggleSort=key=>setSort(s=>s.key===key?{key,dir:s.dir==="asc"?"desc":"asc"}:{key,dir:key==="name"?"asc":"desc"});

  const filtered=leads.filter(l=>{
    if(!matchesSearch(l))return false;
    const statusMatch=filterStatus==="ALL"||l.status===filterStatus;
    const userMatch=filterUser===""||l.created_by===filterUser;
    
    let dateMatch=true;
    if(filterFromDate||filterToDate){
      const leadDate=new Date(l.created_at);
      if(filterFromDate){
        const fromDate=new Date(filterFromDate);
        dateMatch=dateMatch&&leadDate>=fromDate;
      }
      if(filterToDate){
        const toDate=new Date(filterToDate);
        toDate.setHours(23,59,59,999);
        dateMatch=dateMatch&&leadDate<=toDate;
      }
    }
    
    let lenderMatch=true;
    if(filterLender){
      const [lk,ls]=filterLender.split(":");
      const lender=LENDERS.find(x=>x.key===lk);
      lenderMatch=getLenderStatus(l,lender)===ls;
    }

    return statusMatch&&userMatch&&dateMatch&&lenderMatch;
  }).sort((a,b)=>{
    const cmp=sort.key==="name"
      ?(a.name||"").localeCompare(b.name||"",undefined,{sensitivity:"base"})
      :new Date(a.created_at)-new Date(b.created_at);
    return sort.dir==="asc"?cmp:-cmp;
  });

  const sortableTh=(label,key)=>{
    const active=sort.key===key;
    return(
      <th key={key} onClick={()=>toggleSort(key)} aria-sort={active?(sort.dir==="asc"?"ascending":"descending"):"none"} title={`Sort by ${label.toLowerCase()}`} style={{textAlign:"left",padding:"9px 12px",fontSize:11,color:active?"#2563eb":"#64748b",fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",borderBottom:"1px solid #f1f5f9",background:"#fafafa",whiteSpace:"nowrap",cursor:"pointer",userSelect:"none"}}>
        {label} <span style={{opacity:active?1:0.35}}>{active?(sort.dir==="asc"?"▲":"▼"):"↕"}</span>
      </th>
    );
  };

  return(
    <div>
      {/* Search */}
      <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:16,flexWrap:"wrap"}}>
        <div style={{position:"relative",flex:"1 1 320px",maxWidth:460}}>
          <input
            type="text"
            value={search}
            onChange={e=>{setSearch(e.target.value);setShowSuggest(true);}}
            onFocus={()=>setShowSuggest(true)}
            onBlur={()=>setShowSuggest(false)}
            onKeyDown={e=>{if(e.key==="Escape")setShowSuggest(false);}}
            placeholder="🔍  Search institute, contact, email or URL"
            aria-label="Search leads"
            style={{width:"100%",padding:"9px 34px 9px 12px",borderRadius:8,border:"1px solid #cbd5e1",fontSize:13,fontFamily:"inherit",boxSizing:"border-box",outline:"none",background:"#fff"}}
          />
          {search&&(
            <button onMouseDown={e=>e.preventDefault()} onClick={()=>{setSearch("");setShowSuggest(false);}} aria-label="Clear search" style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",fontSize:16,color:"#94a3b8",padding:"0 4px"}}>×</button>
          )}
          {showSuggest&&query&&(
            <div style={{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,background:"#fff",border:"1px solid #e2e8f0",borderRadius:8,boxShadow:"0 8px 20px rgba(0,0,0,0.12)",zIndex:30,overflow:"hidden"}}>
              {suggestions.length===0?(
                <div style={{padding:"10px 12px",fontSize:12,color:"#94a3b8"}}>No leads match</div>
              ):suggestions.map(l=>(
                <div key={l.id} onMouseDown={e=>{e.preventDefault();setShowSuggest(false);onSelectLead(l.id);}} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"8px 12px",cursor:"pointer",borderBottom:"1px solid #f8fafc"}} onMouseEnter={e=>e.currentTarget.style.background="#f1f5f9"} onMouseLeave={e=>e.currentTarget.style.background=""}>
                  <div style={{minWidth:0}}>
                    <div style={{fontSize:13,fontWeight:600,color:"#1e293b",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.name}</div>
                    {l.legal_name&&l.legal_name!==l.name&&<div style={{fontSize:11,color:"#94a3b8",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{l.legal_name}</div>}
                  </div>
                  <Badge status={l.status}/>
                </div>
              ))}
            </div>
          )}
        </div>
        {!loading&&<span style={{fontSize:12,color:"#64748b"}}>{filtered.length===leads.length?`${leads.length} leads`:`${filtered.length} of ${leads.length} leads`}</span>}
      </div>

      {/* Filters */}
      <div style={{display:"flex",gap:16,marginBottom:20,flexWrap:"wrap",alignItems:"flex-end"}}>
        {/* Status Filters */}
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {["ALL",...Object.keys(STATUS_META)].map(s=>{
            const m=STATUS_META[s];
            const active=filterStatus===s;
            return <button key={s} onClick={()=>setFilterStatus(s)} style={{padding:"5px 12px",borderRadius:20,border:"1px solid",borderColor:active?"#2563eb":"#e2e8f0",background:active?"#2563eb":"#fff",color:active?"#fff":"#64748b",fontSize:11,fontWeight:600,cursor:"pointer",transition:"all .15s"}}>{s==="ALL"?"All":m.label}</button>;
          })}
        </div>

        {/* Date Range Filter */}
        <div style={{display:"flex",gap:8,alignItems:"flex-end"}}>
          <div>
            <label style={{display:"block",fontSize:10,fontWeight:600,color:"#475569",marginBottom:4}}>From Date</label>
            <input 
              type="date" 
              value={filterFromDate} 
              onChange={e=>setFilterFromDate(e.target.value)}
              style={{padding:"6px 8px",borderRadius:6,border:"1px solid #e2e8f0",fontSize:12,fontFamily:"inherit",boxSizing:"border-box"}}
            />
          </div>
          <div>
            <label style={{display:"block",fontSize:10,fontWeight:600,color:"#475569",marginBottom:4}}>To Date</label>
            <input 
              type="date" 
              value={filterToDate} 
              onChange={e=>setFilterToDate(e.target.value)}
              style={{padding:"6px 8px",borderRadius:6,border:"1px solid #e2e8f0",fontSize:12,fontFamily:"inherit",boxSizing:"border-box"}}
            />
          </div>
          <button 
            onClick={()=>{}}
            style={{padding:"6px 14px",borderRadius:6,border:"none",background:"#2563eb",color:"#fff",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
          >Go</button>
          {(filterFromDate||filterToDate)&&(
            <button 
              onClick={()=>{setFilterFromDate("");setFilterToDate("");}}
              style={{padding:"6px 14px",borderRadius:6,border:"1px solid #e2e8f0",background:"#fff",color:"#64748b",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}
            >Clear</button>
          )}
        </div>

        {/* Lender Dropdown */}
        <div style={{marginLeft:"auto"}}>
          <label style={{display:"block",fontSize:10,fontWeight:600,color:"#475569",marginBottom:4}}>Filter by Lender</label>
          <select value={filterLender} onChange={e=>setFilterLender(e.target.value)} style={{padding:"6px 12px",borderRadius:6,border:"1px solid #e2e8f0",background:"#fff",color:"#64748b",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"inherit",minWidth:170}}>
            <option value="">All Lenders</option>
            {LENDERS.map(ld=>LENDER_FILTER_STATUSES.map(s=>
              <option key={ld.key+s} value={ld.key+":"+s}>{ld.label} - {LENDER_STATUS[s].label}</option>
            ))}
          </select>
        </div>

        {/* User Dropdown (Management only; everyone else only ever sees their own leads) */}
        {currentUser.role==="Management"&&(
        <div>
          <label style={{display:"block",fontSize:10,fontWeight:600,color:"#475569",marginBottom:4}}>Filter by User</label>
          <select value={filterUser} onChange={e=>setFilterUser(e.target.value)} style={{padding:"6px 12px",borderRadius:6,border:"1px solid #e2e8f0",background:"#fff",color:"#64748b",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"inherit",minWidth:150}}>
            <option value="">All Users</option>
            {users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        )}
      </div>

      {/* Leads Table */}
      {loading?
        <div style={{textAlign:"center",padding:40,color:"#94a3b8"}}>Loading...</div>
      :(
        <div style={{background:"#fff",borderRadius:10,border:"1px solid #e2e8f0"}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
            <thead>
              <tr>
                {["Institute","Created By","Source","Turnover","Status","Progress","Fibe","Avanse","Date"].map(h=>
                  h==="Institute"?sortableTh("Institute","name"):h==="Date"?sortableTh("Date","date"):
                  <th key={h} style={{textAlign:"left",padding:"9px 12px",fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase",letterSpacing:".4px",borderBottom:"1px solid #f1f5f9",background:"#fafafa",whiteSpace:"nowrap"}}>{h}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.length===0?
                <tr><td colSpan={9} style={{textAlign:"center",padding:40,color:"#94a3b8",fontSize:13}}>{query?`No leads match "${search.trim()}"`:"No leads found."}</td></tr>
              :
                filtered.map(l=>(
                  <tr key={l.id} onClick={()=>onSelectLead(l.id)} style={{borderBottom:"1px solid #f8fafc",cursor:"pointer",transition:"background .1s"}} onMouseEnter={e=>e.currentTarget.style.background="#f8fafc"} onMouseLeave={e=>e.currentTarget.style.background=""}>
                    <td style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",fontSize:13,fontWeight:600,color:"#1e293b"}}>
                      {l.name}
                      {l.legal_name&&l.legal_name!==l.name&&<div style={{fontSize:11,color:"#94a3b8",marginTop:1}}>{l.legal_name}</div>}
                    </td>
                    <td style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",fontSize:13,color:"#64748b"}}>{l.users?.name||"Unknown"}</td>
                    <td style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",fontSize:13}}>
                      {l.source?<span style={{fontSize:11,fontWeight:600,padding:"3px 8px",borderRadius:12,background:"#eff6ff",color:"#2563eb"}}>{l.source}</span>:"--"}
                    </td>
                    <td style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",fontSize:13,color:"#64748b"}}>{l.turnover||"--"}</td>
                    <td style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",fontSize:13}}><Badge status={l.status}/></td>
                    <td style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",fontSize:13}}>
                      <div style={{fontSize:10,color:"#64748b"}}>{l.status}</div>
                    </td>
                    {LENDERS.map(ld=>(
                      <td key={ld.key} style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",textAlign:"center"}}><LenderIcon status={getLenderStatus(l,ld)}/></td>
                    ))}
                    <td style={{padding:"9px 12px",borderBottom:"1px solid #f9fafb",verticalAlign:"middle",fontSize:13,color:"#94a3b8"}}>{new Date(l.created_at).toLocaleDateString("en-IN")}</td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}