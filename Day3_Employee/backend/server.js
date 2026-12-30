import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import {rateLimit} from "express-rate-limit";
import {Department,Employee,User,Attendance,Leave,seed,matches} from "./data.js";

const app=express();
const {JWT_SECRET,MONGO_URI,PORT}=process.env;
if(!JWT_SECRET || !MONGO_URI || !PORT) throw Error("Run npm run setup in backend first.");
app.use(cors({origin:"http://localhost:5173"}));
app.use(express.json({limit:"10kb"}));
const today=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"});
const invalid=(res,error)=>res.status(400).json({error});
app.get("/api/health",(_,res)=>res.json({database:mongoose.connection.readyState===1?"connected":"offline"}));
app.post("/api/login",rateLimit({windowMs:60000,limit:12, message:{error:"Wait one minute before you retry."}}),async(req,res)=>{
  const {username,password}=req.body??{};
  if(typeof username!=="string" || typeof password!=="string" || password.length>128)
    return invalid(res,"Enter the lab username and password.");
  const user=await User.findOne({username}).select("+hash");
  if(!user || !(await matches(password,user.hash)))
    return res.status(401).json({error:"Check your username and password."});
  const token=jwt.sign({sub:user.id},JWT_SECRET,{algorithm:"HS256",expiresIn:"1h"});
  res.json({token,role:user.role,username});
});
// Every API route below this line requires a verified token.
app.use("/api",async(req,res,next)=>{
  try {
    const token=req.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
    const claims=jwt.verify(token,JWT_SECRET,{algorithms:["HS256"]});
    req.user=await User.findById(claims.sub).orFail();
    next();
  } catch {
    res.status(401).json({error:"Please sign in again."});
  }
});
function allow(...roles){
  return (req,res,next)=>{
    if(!roles.includes(req.user.role))return res.status(403).json({error:"Your role cannot do this."});
    next();
  };
}
const staff=allow("Admin","HR");
const admin=allow("Admin");
const personal=allow("Employee");
const text=v=>typeof v==="string"?v.trim():"";
const validID=id=>mongoose.isObjectIdOrHexString(id);
function current(req){return Employee.findOne({code:req.user.username==="asha"?"E101":null,active:true})}
async function mine(req,res,next){
  req.person=await current(req);
  if(!req.person)return res.status(403).json({error:"No active employee profile."});
  next();
}
app.get("/api/me",personal,mine,async(req,res)=>{
  const person=await req.person.populate("department","name");
  const check=await Attendance.findOne({employee:person.id,date:today()});
  res.json({person,check,date:today()});
});
app.post("/api/attendance",personal,mine,async(req,res)=>{
  const row={employee:req.person.id,date:today()};
  if(await Attendance.exists(row))return res.status(409).json({error:"Already marked today."});
  res.status(201).json(await Attendance.create({...row,time:new Date()}));
});
app.get("/api/attendance",staff,async(req,res)=>{
  res.json(await Attendance.find({date:today()}).populate("employee","name code").sort({time:1}));
});
app.post("/api/leave",personal,mine,async(req,res)=>{
  const date=text(req.body.date), reason=text(req.body.reason);
  const d=new Date(date);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date||date<=today())
    return invalid(res,"Choose a future date.");
  if(!reason || reason.length>80)return invalid(res,"Enter a reason of 1 to 80 characters.");
  const row={employee:req.person.id,date};
  if(await Leave.exists(row))return res.status(409).json({error:"You already requested this date."});
  res.status(201).json(await Leave.create({...row,reason,status:"Pending"}));
});
app.get("/api/leave",async(req,res)=>{
  const filter={};
  if(req.user.role==="Employee"){
    const person=await current(req);
    if(!person)return res.sendStatus(403);
    filter.employee=person.id;
  }else if(!["Admin","HR"].includes(req.user.role))return res.sendStatus(403);
  res.json(await Leave.find(filter).populate("employee","name code").sort({date:1}));
});
app.patch("/api/leave/:id",staff,async(req,res)=>{
  const status=req.body.status;
  if(!validID(req.params.id)||!["Approved","Rejected"].includes(status))return invalid(res,"Check the decision.");
  const saved=await Leave.findOneAndUpdate(
    {_id:req.params.id,status:"Pending"},{status,by:req.user.username},{returnDocument:"after"});
  if(!saved)return res.status(409).json({error:"No pending request here. Refresh."});
  res.json(saved);
});
app.get("/api/departments",staff,async(req,res)=>res.json(await Department.find().sort({name:1})));
app.post("/api/departments",admin,async(req,res)=>{
  const name=text(req.body.name);
  if(!name||name.length>32)return invalid(res,"Enter a department name of 1 to 32 characters.");
  res.status(201).json(await Department.create({name}));
});
app.patch("/api/departments/:id",admin,async(req,res)=>{
  const name=text(req.body.name);
  if(!validID(req.params.id)||!name||name.length>32)return invalid(res,"Check the department name.");
  const row=await Department.findByIdAndUpdate(req.params.id,{name},{returnDocument:"after"});
  if(!row)return res.sendStatus(404);
  res.json(row);
});
app.delete("/api/departments/:id",admin,async(req,res)=>{
  const department=req.params.id;
  if(!validID(department))return invalid(res,"Check the department ID.");
  if(await Employee.exists({department}))return res.status(409).json({error:"Move the employees first."});
  res.json({deleted:!!await Department.findByIdAndDelete(department)});
});
app.get("/api/employees",staff,async(req,res)=>{
  const {q="",department="",status="",page="1"}=req.query;
  if(typeof q!=="string"||q.length>40||!/^\d{1,5}$/.test(String(page))||Number(page)<1)
    return invalid(res,"Check the search and page number.");
  const filter={};
  if(q.trim()){
    const escaped=q.trim().replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,"\\$&");
    filter.name={$regex:escaped,$options:"i"};
  }
  if(department){
    if(!validID(department))return invalid(res,"Check the department.");
    filter.department=department;
  }
  if(status)filter.active=status==="Active";
  const rows=await Employee.find(filter).sort({code:1}).skip((Number(page)-1)*2)
    .limit(2).populate("department","name");
  const total=await Employee.countDocuments(filter);
  res.json({rows,total});
});
async function details(req,res,next){
  const code=text(req.body.code).toUpperCase(),name=text(req.body.name),job=text(req.body.job);
  const department=req.body.department,active=req.body.active;
  if(!/^E[0-9]{3}$/.test(code)||!name||name.length>40||!job||job.length>40||typeof active!=="boolean")
    return invalid(res,"Use E and three digits, a name and a job title.");
  if(!validID(department)||!await Department.exists({_id:department}))return invalid(res,"Select a department.");
  req.record={code,name,job,department,active}; next();
}
app.post("/api/employees",staff,details,async(req,res)=>{
  res.status(201).json(await Employee.create(req.record));
});
app.put("/api/employees/:id",staff,details,async(req,res)=>{
  const row=await Employee.findById(req.params.id);
  if(!row)return res.sendStatus(404);
  if(req.record.code!==row.code)return invalid(res,"Keep the same employee code.");
  Object.assign(row,req.record);
  res.json(await row.save());
});
app.delete("/api/employees/:id",admin,async(req,res)=>{
  const row=await Employee.findById(req.params.id);
  if(!row)return res.sendStatus(404);
  if(row.code==="E101"||await Attendance.exists({employee:row.id})||await Leave.exists({employee:row.id}))
    return res.status(409).json({error:"Keep the linked profile. Use Inactive instead."});
  await row.deleteOne();
  res.json({deleted:true});
});
app.get("/api/report",staff,async(req,res)=>{
  const groups=await Employee.aggregate([
    {$match:{active:true}},
    {$group:{_id:"$department",count:{$sum:1}}}
  ]);
  const deps=await Department.find().sort({name:1});
  const byDepartment=deps.map(d=>({name:d.name,count:groups.find(g=>g._id.equals(d._id))?.count??0}));
  const total=await Employee.countDocuments();
  const active=await Employee.countDocuments({active:true});
  const present=await Attendance.countDocuments({date:today()});
  const pending=await Leave.countDocuments({status:"Pending"});
  res.json({total,active,present,pending,byDepartment,date:today()});
});
app.use((err,req,res,next)=>{
  if(err.code===11000)return res.status(409).json({error:"This record already exists."});
  if(err.name==="CastError"||err.status===400)return invalid(res,"Check your input.");
  res.status(500).json({error:"Server error. Check MongoDB and try again."});
});
try{
  await mongoose.connect(MONGO_URI,{serverSelectionTimeoutMS:5000});
  await seed();
  console.log("MongoDB connected");
  app.listen(Number(PORT),"127.0.0.1",()=>console.log("API: http://127.0.0.1:"+PORT));
}catch(e){console.error("Startup failed:",e.message);process.exit(1)}
