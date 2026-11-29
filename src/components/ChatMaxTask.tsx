import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, ArrowUpRight, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RichAnswer } from "@/components/RichAnswer";
import { supabase } from "@/integrations/supabase/client";
import { authHeaders } from "@/lib/authHeaders";
export function ChatMaxTask({id}:{id:string}) {
  const [task,setTask]=useState<{status:string;result:string|null;error:string|null}|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{let stopped=false;let timer:ReturnType<typeof setTimeout>|undefined;
    async function poll(){try{const {data,error}=await supabase.from("max_tasks").select("status,result,error").eq("id",id).single();if(error)throw error;if(stopped)return;setTask(data);if(data.status==="queued"||data.status==="running"){await fetch("/api/max",{method:"POST",headers:{"Content-Type":"application/json",...(await authHeaders())},body:JSON.stringify({action:"tick",id})});if(!stopped)timer=setTimeout(()=>void poll(),5000);}}catch{if(!stopped){setError("Couldn't refresh this task.");timer=setTimeout(()=>void poll(),10000);}}}
    void poll();return()=>{stopped=true;if(timer)clearTimeout(timer);};},[id]);
  const running=!task||task.status==="queued"||task.status==="running";
  return <div className="space-y-3 border-l-2 border-primary pl-4"><div className="flex items-center gap-2 text-sm font-medium">{running&&<Loader2 className="h-4 w-4 animate-spin"/>}MAX · {task?.status??"Starting"}<Button asChild variant="ghost" size="sm" className="ml-auto"><Link to="/max" search={{task:id}}><ArrowUpRight/>Open MAX</Link></Button>{running&&<Button variant="ghost" size="icon" aria-label="Stop MAX task" title="Stop task" onClick={async()=>{const r=await fetch("/api/max",{method:"POST",headers:{"Content-Type":"application/json",...(await authHeaders())},body:JSON.stringify({action:"cancel",id})});if(r.ok)setTask(t=>({status:"cancelled",result:t?.result??null,error:null}));else setError("Couldn't stop this task.");}}><Square/></Button>}</div>{task?.result&&<RichAnswer text={task.result}/>}<p className="text-sm text-destructive">{task?.error??error}</p></div>;
}