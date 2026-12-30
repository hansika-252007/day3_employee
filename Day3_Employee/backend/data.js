import mongoose from "mongoose";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
const derive = promisify(scrypt);
const options = {N:131072,r:8,p:1,maxmem:256*1024*1024};
const unique = {type:String,unique:true,required:true};
export const Department = mongoose.model("Department", {name:unique});
export const User = mongoose.model("User", {
  username:unique, role:String, hash:{type:String,select:false}
});
export const Employee = mongoose.model("Employee",{
  code:unique, name:String, job:String, active:Boolean,
  department:{type:mongoose.Schema.Types.ObjectId,ref:"Department"}
});
const activity = {employee:{type:mongoose.Schema.Types.ObjectId,ref:"Employee"},date:String};
const attendance = new mongoose.Schema({...activity,time:Date});
attendance.index({employee:1,date:1},{unique:true});
export const Attendance = mongoose.model("Attendance",attendance);
const leave = new mongoose.Schema({...activity,reason:String,status:String,by:String});
leave.index({employee:1,date:1},{unique:true});
export const Leave = mongoose.model("Leave",leave);
export async function hashPassword(password){
  const salt=randomBytes(16).toString("hex");
  const key=await derive(password,salt,64,options);
  return salt+":"+key.toString("hex");
}
export async function matches(password,hash){
  const [salt,stored]=hash.split(":");
  const check=await derive(password,salt,64,options);
  return timingSafeEqual(check,Buffer.from(stored,"hex"));
}
// Install demo records only once. Deleting a practice record must survive a restart.
const Setup=mongoose.model("Setup",{label:String});
export async function seed(){
  await Promise.all([User,Employee,Department,Attendance,Leave].map(m=>m.init()));
  if(await Setup.exists({label:"ready"}))return;
  if(await User.exists({}))throw Error("Partial setup. Ask the instructor to check the lab database.");
  const logins=[];
  for(const [username,role] of [["admin","Admin"],["hr","HR"],["asha","Employee"]]){
    const password=randomBytes(12).toString("hex");
    await User.create({username,role,hash:await hashPassword(password)});
    logins.push(username+"  "+password);
  }
  fs.writeFileSync("logins.txt",logins.join("\n")+"\n",{flag:"wx",mode:0o600});
  const deps=await Department.create([{name:"IT"},{name:"Sales"},{name:"Support"}]);
  await Employee.create([
    ["E101","Asha Rao","Developer",0],["E102","Ravi Das","Tester",0],
    ["E103","Meera Roy","Sales lead",1],["E104","Dev Kumar","Analyst",2]
  ].map(([code,name,job,d])=>({code,name,job,department:deps[d]._id,active:true})));
  await Setup.create({label:"ready"});
  console.log("First run: see backend/logins.txt for local demo logins.");
}
