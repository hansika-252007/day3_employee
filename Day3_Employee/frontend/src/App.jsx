import React,{useState,useEffect} from "react";

const api="http://127.0.0.1:5055/api";
async function send(path,token,method="GET",data){
  const headers={};
  if(token) headers.Authorization="Bearer "+token;
  if(data) headers["Content-Type"]="application/json";
  const result=await fetch(api+path,{method,headers,body:JSON.stringify(data)});
  const reply=await result.json();
  if(!result.ok)throw Error(reply.error || "Check the request.");
  return reply;
}

export default function App(){
  const [user,setUser]=useState(null);
  const [notice,tell]=useState("");
  async function login(e){
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.target));
    try{
      const result=await send("/login",null,"POST",fields);
      setUser(result);
      tell("");
    }catch(err){tell(err.message)}
  }
  if(!user)return <main className="login">
    <h1>Employee sign in</h1>
    <form onSubmit={login}>
      <label>Username<input name="username" autoComplete="username" required/></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required/></label>
      <button>Sign in</button>
    </form><p role="status">{notice}</p>
  </main>;
  return <Office user={user} logout={()=>setUser(null)}/>;
}

function Office({user,logout}){
  const admin=user.role==="Admin", personal=user.role==="Employee";
  const tabs=personal?["My profile","Leave"]:["Dashboard","Employees","Departments","Attendance","Leave"];
  const [tab,open]=useState(tabs[0]);
  const [notice,tell]=useState("");
  const [data,setData]=useState(null);
  const [deps,setDeps]=useState([]);
  const [query,setQuery]=useState({q:"",department:"",status:"",page:1});
  const [edit,select]=useState(null);
  const [tick,refresh]=useState(0);
  const request=(path,method,body)=>send(path,user.token,method,body);
  useEffect(()=>{
    let active=true;
    async function load(){
      const paths={"My profile":"/me",Dashboard:"/report",Employees:"/employees?"+new URLSearchParams(query),
        Departments:"/departments",Attendance:"/attendance",Leave:"/leave"};
      try{
        const result=await request(paths[tab]);
        if(tab==="Employees"){
          const list=await request("/departments");
          if(active)setDeps(list);
        }
        if(active)setData(result);
      }catch(err){if(active)tell(err.message)}
    }
    load();
    return ()=>{active=false};
  },[tab,tick,query]);
  async function change(path,method,body,success){
    try{
      await request(path,method,body);
      tell(success);
      select(null);
      if(tab==="Employees")setQuery({q:"",department:"",status:"",page:1});
      refresh(t=>t+1);
      return true;
    }catch(err){tell(err.message);return false}
  }
  function go(t){tell("");setData(null);select(null);open(t);refresh(v=>v+1)}
  const employeeTab=tab==="Employees";
  function savePerson(e){
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.target));
    fields.active=fields.active==="Active";
    change("/employees"+(edit._id?"/"+edit._id:""),edit._id?"PUT":"POST",fields,"Employee saved.");
  }
  function saveDept(e){
    e.preventDefault();
    const name=new FormData(e.target).get("name");
    change("/departments"+(edit._id?"/"+edit._id:""),edit._id?"PATCH":"POST",{name},"Department saved.");
  }
  function remove(path,row){
    if(confirm("Delete "+row.name+"?"))change(path+"/"+row._id,"DELETE",undefined,"Record deleted.");
  }
  function choose(key,value){setQuery({...query,[key]:value,page:1})}
  async function apply(e){
    e.preventDefault();
    const form=e.target;
    if(await change("/leave","POST",Object.fromEntries(new FormData(form)),"Request sent."))form.reset();
  }
  return <main>
    <header><strong>Employee register</strong><span>{user.username} ({user.role})</span><button className="light" onClick={logout}>Sign out</button></header>
    <nav>{tabs.map(t=><button className={t===tab?"selected":"light"} key={t} onClick={()=>go(t)}>{t}</button>)}</nav>
    <p role="status">{notice}</p>
    {!data?<p>Waiting for the server…</p>:<>
    {tab==="Dashboard"&&<>
      <h1>Dashboard</h1>
      <p>Attendance date: {data.date} (IST)</p>
      <section className="stats">{[["Total employees",data.total],["Active",data.active],["Present today",data.present],["Pending requests",data.pending]].map(([label,value])=>
        <div key={label}>{label}<b>{value}</b></div>)}</section>
      <h2>Active employees by department</h2>
      <table><thead><tr><th>Department</th><th>Active employees</th></tr></thead>
      <tbody>{data.byDepartment.map(d=><tr key={d.name}><td>{d.name}</td><td>{d.count}</td></tr>)}</tbody></table>
    </>}
    {tab==="My profile"&&<>
      <h1>{data.person.name}</h1><p>{data.person.code} · {data.person.job} · {data.person.department.name}</p>
      <h2>Attendance for {data.date} (IST)</h2>
      {data.check?<p>Present today</p>:<button onClick={()=>change("/attendance","POST",{},"Attendance saved.")}>Mark present</button>}
    </>}
    {(employeeTab||tab==="Departments")&&<>
      <div className="row"><h1>{tab}</h1>{(employeeTab||admin)&&<button onClick={()=>{select({});tell("")}}>{employeeTab?"Add employee":"Add department"}</button>}</div>
      {edit&&(employeeTab?<form key={edit._id||"new"} onSubmit={savePerson}>
        <label>Code<input name="code" placeholder="E105" required readOnly={!!edit._id} defaultValue={edit.code}/></label>
        <label>Name<input name="name" required defaultValue={edit.name}/></label>
        <label>Job title<input name="job" required defaultValue={edit.job}/></label>
        <label>Department<select name="department" defaultValue={edit.department?._id||""} required>
          <option value="">Choose one</option>{deps.map(d=><option key={d._id} value={d._id}>{d.name}</option>)}</select></label>
        <label>Status<select name="active" defaultValue={edit.active===false?"Inactive":"Active"}><option>Active</option><option>Inactive</option></select></label>
        <button>Save</button><button type="button" className="light" onClick={()=>select(null)}>Cancel</button>
      </form>:<form key={edit._id||"new"} onSubmit={saveDept}>
        <label>Department name<input name="name" defaultValue={edit.name} required/></label>
        <button>Save</button><button type="button" className="light" onClick={()=>select(null)}>Cancel</button>
      </form>)}
      {employeeTab&&<div className="filters">
        <label>Search name<input placeholder="Type a name" value={query.q} onChange={e=>choose("q",e.target.value)}/></label>
        <label>Department<select value={query.department} onChange={e=>choose("department",e.target.value)}>
          <option value="">All departments</option>{deps.map(d=><option key={d._id} value={d._id}>{d.name}</option>)}</select></label>
        <label>Status<select value={query.status} onChange={e=>choose("status",e.target.value)}><option value="">Any status</option><option>Active</option><option>Inactive</option></select></label>
      </div>}
      <table><thead><tr>{(employeeTab?["Code","Name","Job title","Department","Status","Actions"]:["Department",admin?"Actions":""]).map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{(employeeTab?data.rows:data).map(row=><tr key={row._id}>
        {employeeTab&&<td>{row.code}</td>}<td>{row.name}</td>
        {employeeTab&&<><td>{row.job}</td><td>{row.department?.name}</td><td>{row.active?"Active":"Inactive"}</td></>}
        <td>{(employeeTab||admin)&&<button className="light" onClick={()=>select(row)}>Edit</button>}
        {admin&&<button className="remove" onClick={()=>remove(employeeTab?"/employees":"/departments",row)}>Delete</button>}</td>
      </tr>)}</tbody></table>
      {employeeTab&&<div className="pages">
        <button disabled={query.page<=1} onClick={()=>setQuery({...query,page:query.page-1})}>Previous</button>
        <span>Page {query.page} of {Math.max(1,Math.ceil(data.total/2))} ({data.total} matches)</span>
        <button disabled={query.page*2>=data.total} onClick={()=>setQuery({...query,page:query.page+1})}>Next</button></div>}
    </>}
    {tab==="Attendance"&&<><h1>Today’s attendance</h1>
      {data.length===0?<p>No check-ins today.</p>:data.map(a=><p key={a._id}>{a.employee.code} · {a.employee.name} · {a.date} · Present</p>)}</>}
    {tab==="Leave"&&<>
      <h1>{personal?"My leave":"Leave requests"}</h1>
      {personal&&<form onSubmit={apply}>
        <label>Leave date<input type="date" name="date" required/></label>
        <label>Reason<input name="reason" maxLength="80" required/></label><button>Apply</button></form>}
      {data.length===0?<p>No requests yet.</p>:<table><thead><tr>{["Employee","Date","Reason","Status","Decision"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{data.map(row=><tr key={row._id}><td>{row.employee.name}</td><td>{row.date}</td><td>{row.reason}</td><td>{row.status}</td>
        <td>{!personal&&row.status==="Pending"?["Approve","Reject"].map(word=><button key={word} onClick={()=>
          change("/leave/"+row._id,"PATCH",{status:word==="Approve"?"Approved":"Rejected"},"Decision saved.")}>{word}</button>):row.by||"Awaiting review"}</td></tr>)}</tbody></table>}
    </>}
    </>}
  </main>;
}
